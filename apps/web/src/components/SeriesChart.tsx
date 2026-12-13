'use client';

import {
  CandlestickSeries,
  ColorType,
  createChart,
  HistogramSeries,
  LineSeries,
  LineStyle,
  type IChartApi,
  type Time,
} from 'lightweight-charts';
import { chartTheme } from '@/lib/chartTheme';
import { useEffect, useMemo, useRef } from 'react';
import { ChartFrame } from './ChartFrame';
import { applyInitialRange, MAX_SPACING, MIN_SPACING, pinCrosshairToClose, tickPrices, timeFmt } from '@/lib/chartConfig';
import { attachCloseTip } from '@/lib/closeTip';

const UP = '#d63a3a'; // 台股慣例:紅漲
const DOWN = '#168a5c'; // 綠跌

export interface LinePoint {
  time: string;
  value: number | null;
}
export type SeriesSpec =
  | { id: string; kind: 'candle'; label: string; data: { time: string; open: number; high: number; low: number; close: number }[] }
  | { id: string; kind: 'line'; label: string; color: string; data: LinePoint[] }
  | { id: string; kind: 'bar'; label: string; data: LinePoint[] };

interface Props {
  title: string;
  series: SeriesSpec[];
  /** 水平參考線(例如 Put/Call Ratio 的 1.0、淨部位的 0) */
  refLines?: { value: number; label: string }[];
  /** 預設顯示最近幾根(沒有操作時);預設 25,和其他圖表一致 */
  height?: number;
  /** 低波動商品(如匯率)用:價格軸上下留白縮到最小,讓小幅波動占滿圖面 */
  tight?: boolean;
  note?: string;
  /** 放在別的卡片裡時不再自己加邊框 */
  bare?: boolean;
}

const FULL_HEIGHT = 'max(260px, 60vh)';

/**
 * 通用走勢圖(K 線 / 折線 / 長條),操作方式與個股圖表一致:預設最近 25 根、可縮放拖曳(有極限、不彈回)、可全螢幕。
 * 父元件每次重繪都會產生新的陣列,所以用資料內容算出的 key 決定要不要重建圖表,避免縮放位置被重置。
 */
export function SeriesChart({ title, series, refLines = [], height = 220, note, bare = false, tight = false }: Props) {
  const el = useRef<HTMLDivElement | null>(null);
  const key = useMemo(
    () => series.map((s) => `${s.id}:${s.data.length}:${s.data[s.data.length - 1]?.time ?? ''}:${JSON.stringify(s.data[s.data.length - 1] ?? '')}`).join('|') + refLines.map((r) => r.value).join(','),
    [series, refLines],
  );
  const seriesRef = useRef(series);
  seriesRef.current = series;
  const refLinesRef = useRef(refLines);
  refLinesRef.current = refLines;

  useEffect(() => {
    const host = el.current;
    if (!host) return;
    const chart: IChartApi = createChart(host, {
      autoSize: true,
      localization: { timeFormatter: timeFmt, tickmarksPriceFormatter: tickPrices },
      height,
      layout: { background: { type: ColorType.Solid, color: chartTheme().bg }, textColor: chartTheme().text, fontFamily: 'var(--font-mono), monospace', fontSize: 11 },
      grid: { vertLines: { color: chartTheme().grid }, horzLines: { color: chartTheme().grid } },
      rightPriceScale: { borderColor: chartTheme().border, ...(tight ? { scaleMargins: { top: 0.04, bottom: 0.04 } } : {}) },
      timeScale: { borderColor: chartTheme().border, rightOffset: 0, minBarSpacing: MIN_SPACING, maxBarSpacing: MAX_SPACING, fixLeftEdge: true, fixRightEdge: true, lockVisibleTimeRangeOnResize: true },
      handleScale: { axisPressedMouseMove: { time: true, price: false }, axisDoubleClickReset: { time: true, price: true } },
      crosshair: { mode: 1 },
    });

    const guard = (e: WheelEvent) => {
      if (e.deltaY < 0 && chart.timeScale().options().barSpacing >= MAX_SPACING - 0.6) {
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    };
    host.addEventListener('wheel', guard, { capture: true, passive: false });

    let total = 0;
    let first = true;
    let detachTip = () => {};
    for (const s of seriesRef.current) {
      if (s.kind === 'candle') {
        const c = chart.addSeries(CandlestickSeries, { upColor: UP, downColor: DOWN, borderUpColor: UP, borderDownColor: DOWN, wickUpColor: UP, wickDownColor: DOWN, priceLineVisible: false });
        c.setData(s.data.map((d) => ({ ...d, time: d.time as Time })));
        total = Math.max(total, s.data.length);
        const tip = attachCloseTip(host, chart, s.data.map((d) => ({ time: d.time, close: d.close })));
        chart.applyOptions({ crosshair: { mode: 0 } });
        const unpin = pinCrosshairToClose(chart, c, s.data.map((d) => ({ time: d.time, close: d.close })));
        detachTip = () => { tip(); unpin(); };
        if (first) refLinesRef.current.forEach((r) => c.createPriceLine({ price: r.value, color: chartTheme().dim, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: r.label }));
      } else if (s.kind === 'line') {
        const l = chart.addSeries(LineSeries, { color: s.color, lineWidth: 2, priceLineVisible: false, lastValueVisible: true });
        l.setData(s.data.map((d) => (d.value === null ? { time: d.time as Time } : { time: d.time as Time, value: d.value })));
        total = Math.max(total, s.data.length);
        if (first) refLinesRef.current.forEach((r) => l.createPriceLine({ price: r.value, color: chartTheme().dim, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: r.label }));
      } else {
        const b = chart.addSeries(HistogramSeries, { priceLineVisible: false, lastValueVisible: false });
        b.setData(s.data.map((d) => (d.value === null ? { time: d.time as Time } : { time: d.time as Time, value: d.value, color: d.value >= 0 ? `${UP}cc` : `${DOWN}cc` })));
        total = Math.max(total, s.data.length);
        if (first) refLinesRef.current.forEach((r) => b.createPriceLine({ price: r.value, color: chartTheme().dim, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: r.label }));
      }
      first = false;
    }
    const stopRange = total > 0 ? applyInitialRange([chart], host, total) : () => {};

    if (process.env.NODE_ENV !== 'production') {
      const w = window as unknown as { __zysSeriesCharts?: Record<string, IChartApi> };
      (w.__zysSeriesCharts ??= {})[title] = chart;
    }
    return () => {
      stopRange();
      detachTip();
      host.removeEventListener('wheel', guard, true);
      chart.remove();
    };
    // 只在資料內容(key)或高度改變時重建
  }, [key, height, title, tight]);

  return (
    <ChartFrame title={title}>
      {(full) => (
        <div className={bare ? 'overflow-hidden rounded-md border border-line' : 'card overflow-hidden'}>
          {/* 標題一行不折行（w-0 min-w-full：圖例太長時在卡片內橫向捲動，不會把整頁撐寬）；只有一條線且名稱和標題相同時不重複顯示圖例，同排兩張卡的圖表才會切齊 */}
          <div className="flex w-0 min-w-full items-center gap-x-4 overflow-x-auto whitespace-nowrap px-3 pt-2 pr-24 text-xs">
            <span className="truncate font-medium text-ink-soft">{title}</span>
            {(series.length === 1 && series[0]!.label === title ? [] : series).map((s) => (
              <span key={s.id} className="flex items-center gap-1 text-ink-mute">
                <span className="inline-block h-2 w-3 rounded-sm" style={{ background: s.kind === 'line' ? s.color : s.kind === 'candle' ? UP : '#999' }} />
                {s.label}
              </span>
            ))}
          </div>
          <div ref={el} style={{ height: full ? FULL_HEIGHT : height }} />
          {note && <p className="px-3 pb-2 text-xs text-ink-mute">{note}</p>}
        </div>
      )}
    </ChartFrame>
  );
}
