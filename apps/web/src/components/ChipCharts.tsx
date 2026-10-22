'use client';

import {
  ColorType,
  createChart,
  HistogramSeries,
  LineSeries,
  type IChartApi,
  type SeriesDataItemTypeMap,
  type Time,
} from 'lightweight-charts';
import { useEffect, useRef } from 'react';
import type { ChipRow } from '@zys/shared';
import { ChartFrame } from './ChartFrame';
import { defaultRange, MAX_SPACING, MIN_SPACING } from '@/lib/chartConfig';

const UP = '#d63a3a'; // 買超(台股慣例:紅)
const DOWN = '#168a5c'; // 賣超(綠)

type Pane = 'foreign' | 'trust' | 'dealer' | 'margin' | 'short';
const PANES: { key: Pane; title: string; kind: 'bar' | 'line'; color?: string }[] = [
  { key: 'foreign', title: '外資買賣超(張)', kind: 'bar' },
  { key: 'trust', title: '投信買賣超(張)', kind: 'bar' },
  { key: 'dealer', title: '自營商買賣超(張)', kind: 'bar' },
  { key: 'margin', title: '融資餘額(張)', kind: 'line', color: '#2f7fc1' },
  { key: 'short', title: '融券餘額(張)', kind: 'line', color: '#8e44ad' },
];
const HEIGHT = 120;
const FULL_HEIGHT = 'max(150px, 19vh)';

/** 三大法人買賣超與融資融券走勢。各圖共用同一組日期,時間軸同步;縮放與拖曳有原生極限。 */
export function ChipCharts({ rows }: { rows: ChipRow[] }) {
  const refs = useRef<Partial<Record<Pane, HTMLDivElement | null>>>({});

  useEffect(() => {
    const charts: IChartApi[] = [];
    const cleanups: (() => void)[] = [];

    for (const pane of PANES) {
      const el = refs.current[pane.key];
      if (!el) continue;
      const chart = createChart(el, {
        autoSize: true,
        height: HEIGHT,
        layout: { background: { type: ColorType.Solid, color: '#ffffff' }, textColor: '#4a5568', fontFamily: 'var(--font-mono), monospace', fontSize: 11 },
        grid: { vertLines: { color: '#eef1f5' }, horzLines: { color: '#eef1f5' } },
        rightPriceScale: { borderColor: '#d3dae4' },
        timeScale: { borderColor: '#d3dae4', rightOffset: 0, minBarSpacing: MIN_SPACING, maxBarSpacing: MAX_SPACING, fixLeftEdge: true, fixRightEdge: true, lockVisibleTimeRangeOnResize: true },
        handleScale: { axisPressedMouseMove: { time: true, price: false }, axisDoubleClickReset: { time: true, price: true } },
        crosshair: { mode: 1 },
      });
      charts.push(chart);

      // 已放大到上限還繼續往前滾:擋掉,避免圖表在極限處緩慢漂移
      const guard = (e: WheelEvent) => {
        if (e.deltaY < 0 && chart.timeScale().options().barSpacing >= MAX_SPACING - 0.6) {
          e.stopImmediatePropagation();
          e.preventDefault();
        }
      };
      el.addEventListener('wheel', guard, { capture: true, passive: false });
      cleanups.push(() => el.removeEventListener('wheel', guard, true));

      const value = (r: ChipRow) =>
        pane.key === 'foreign' ? r.foreign : pane.key === 'trust' ? r.trust : pane.key === 'dealer' ? r.dealer : pane.key === 'margin' ? r.margin : r.short;
      if (pane.kind === 'bar') {
        const s = chart.addSeries(HistogramSeries, { priceLineVisible: false, lastValueVisible: false });
        s.setData(
          rows.map((r) => {
            const v = value(r);
            return v === null ? { time: r.date as Time } : { time: r.date as Time, value: v, color: v >= 0 ? `${UP}cc` : `${DOWN}cc` };
          }) as SeriesDataItemTypeMap['Histogram'][],
        );
      } else {
        const s = chart.addSeries(LineSeries, { color: pane.color, lineWidth: 2, priceLineVisible: false, lastValueVisible: true });
        s.setData(
          rows.map((r) => {
            const v = value(r);
            return v === null ? { time: r.date as Time } : { time: r.date as Time, value: v };
          }) as SeriesDataItemTypeMap['Line'][],
        );
      }
    }

    const initial = defaultRange(rows.length);
    charts.forEach((c) => c.timeScale().setVisibleLogicalRange(initial));

    let syncing = false;
    charts.forEach((src) => {
      src.timeScale().subscribeVisibleLogicalRangeChange((range) => {
        if (syncing || !range) return;
        syncing = true;
        charts.forEach((dst) => dst !== src && dst.timeScale().setVisibleLogicalRange(range));
        syncing = false;
      });
    });

    // 僅開發模式:讓自動化測試能讀取圖表狀態
    if (process.env.NODE_ENV !== 'production') (window as unknown as { __zysCharts?: IChartApi[] }).__zysCharts = charts;

    return () => {
      cleanups.forEach((fn) => fn());
      charts.forEach((c) => c.remove());
    };
  }, [rows]);

  return (
    <ChartFrame title="三大法人與融資融券">
      {(full) => (
    <div className="card overflow-hidden">
      {PANES.map((p, i) => (
        <div key={p.key} className={i > 0 ? 'border-t border-line' : ''}>
          <p className="px-3 pt-2 text-xs text-ink-faint">{p.title}</p>
          <div
            ref={(el) => {
              refs.current[p.key] = el;
            }}
            style={{ height: full ? FULL_HEIGHT : HEIGHT }}
          />
        </div>
      ))}
    </div>
      )}
    </ChartFrame>
  );
}
