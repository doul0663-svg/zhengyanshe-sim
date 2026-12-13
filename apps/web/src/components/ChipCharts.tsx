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
import { chartTheme } from '@/lib/chartTheme';
import { useEffect, useRef } from 'react';
import type { ChipRow } from '@zys/shared';
import { ChartFrame } from './ChartFrame';
import { applyInitialRange, MAX_SPACING, MIN_SPACING, monthFmt, timeFmt } from '@/lib/chartConfig';

const UP = '#d63a3a'; // 買超(台股慣例:紅)
const DOWN = '#168a5c'; // 賣超(綠)

type Pane = 'margin' | 'short';
const PANES: { key: Pane; title: string; kind: 'bar' | 'line'; color?: string }[] = [
  { key: 'margin', title: '融資餘額（張）', kind: 'line', color: '#2f7fc1' },
  { key: 'short', title: '融券餘額（張）', kind: 'line', color: '#8e44ad' },
];
const HEIGHT = 120;
const FULL_HEIGHT = 'max(150px, 19vh)';

/** 目前值在歷史資料中的位置(百分位:歷史上有多少比例的日子不高於現在)與 20% / 80% 分界值 */
function position(rows: ChipRow[], key: 'margin' | 'short') {
  const vals = rows.map((r) => r[key]).filter((v): v is number => v !== null);
  if (vals.length < 30) return null;
  const cur = vals[vals.length - 1]!;
  const sorted = [...vals].sort((a, b) => a - b);
  const q = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(p * (sorted.length - 1)))]!;
  const pct = Math.round((sorted.filter((v) => v <= cur).length / sorted.length) * 100);
  return { cur, pct, n: vals.length, p20: q(0.2), p80: q(0.8), label: pct >= 80 ? '偏高' : pct <= 20 ? '偏低' : '中間' };
}

/** 融資融券走勢,並標示目前相對歷史資料的位置。各圖共用同一組日期,時間軸同步;縮放與拖曳有原生極限。 */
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
        layout: { background: { type: ColorType.Solid, color: chartTheme().bg }, textColor: chartTheme().text, fontFamily: 'var(--font-mono), monospace', fontSize: 11 },
        grid: { vertLines: { color: chartTheme().grid }, horzLines: { color: chartTheme().grid } },
        rightPriceScale: { borderColor: chartTheme().border },
        timeScale: { borderColor: chartTheme().border, rightOffset: 0, minBarSpacing: MIN_SPACING, maxBarSpacing: MAX_SPACING, fixLeftEdge: true, fixRightEdge: true, lockVisibleTimeRangeOnResize: true },
        handleScale: { axisPressedMouseMove: { time: true, price: false }, axisDoubleClickReset: { time: true, price: true } },
        crosshair: { mode: 1 },
        localization: { timeFormatter: timeFmt },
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

      const value = (r: ChipRow) => (pane.key === 'margin' ? r.margin : r.short);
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
        const pos = position(rows, pane.key as 'margin' | 'short');
        if (pos) {
          s.createPriceLine({ price: pos.p80, color: '#d63a3a66', lineWidth: 1, lineStyle: 2, axisLabelVisible: false, title: '' });
          s.createPriceLine({ price: pos.p20, color: '#16805666', lineWidth: 1, lineStyle: 2, axisLabelVisible: false, title: '' });
        }
        s.setData(
          rows.map((r) => {
            const v = value(r);
            return v === null ? { time: r.date as Time } : { time: r.date as Time, value: v };
          }) as SeriesDataItemTypeMap['Line'][],
        );
      }
    }

    cleanups.push(applyInitialRange(charts, refs.current[PANES[0]!.key], rows.length));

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
    <ChartFrame title="融資融券">
      {(full) => (
    <div className="card overflow-hidden">
      {PANES.map((p, i) => (
        <div key={p.key} className={i > 0 ? 'border-t border-line' : ''}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 pt-2 text-xs text-ink-mute">
            <span>{p.title}</span>
            {(() => {
              const pos = position(rows, p.key as 'margin' | 'short');
              if (!pos) return null;
              const cls = pos.label === '偏高' ? 'bg-danger-soft text-up' : pos.label === '偏低' ? 'bg-down-soft text-down' : 'bg-paper text-ink-soft';
              return (
                <>
                  <span className={`rounded px-1.5 py-0.5 font-medium ${cls}`}>{pos.label}</span>
                  <span>
                    目前 <span className="num text-ink">{pos.cur.toLocaleString('en-US')}</span> 位於近 {pos.n} 個交易日的第 <span className="num text-ink">{pos.pct}</span> 百分位
                    <span className="ml-2">（虛線：紅 = 80% 分界、綠 = 20% 分界；只描述相對位置，不是買賣訊號）</span>
                  </span>
                </>
              );
            })()}
          </div>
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
