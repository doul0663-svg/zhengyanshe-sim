'use client';

import {
  CandlestickSeries,
  ColorType,
  createChart,
  createSeriesMarkers,
  LineSeries,
  type IChartApi,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type Time,
} from 'lightweight-charts';
import { chartTheme } from '@/lib/chartTheme';
import { useEffect, useRef, useState } from 'react';
import type { Bar, ChartPattern } from '@zys/shared';
import { ChartFrame } from './ChartFrame';
import { OhlcBar } from './OhlcBar';
import { applyInitialRange, mainChartHeight, MAX_SPACING, MIN_SPACING, phonePriceHeight, pinCrosshairToClose, tickPrices, timeFmt } from '@/lib/chartConfig';
import { attachCloseTip } from '@/lib/closeTip';

const UP = '#d63a3a';
const DOWN = '#168a5c';

/**
 * K 線圖 + 選中的價格形態(關鍵轉折點、頸線或三角形邊線、突破標記)。
 * 圖表只建立一次;換選不同形態時只更新線條與標記,不會重建圖表,所以不會重設縮放與拖曳位置。
 */
export function PatternShapeChart({ bars, pattern }: { bars: Bar[]; pattern: ChartPattern | null }) {
  const [hoverDate, setHoverDate] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const api = useRef<{
    chart: IChartApi;
    candle: ISeriesApi<'Candlestick'>;
    markers: ISeriesMarkersPluginApi<Time>;
    lines: ISeriesApi<'Line'>[];
  } | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    const chart = createChart(ref.current, {
      autoSize: true,
      localization: { timeFormatter: timeFmt, tickmarksPriceFormatter: tickPrices },
      height: 400,
      layout: { background: { type: ColorType.Solid, color: chartTheme().bg }, textColor: chartTheme().text, fontFamily: 'var(--font-mono), monospace', fontSize: 11 },
      grid: { vertLines: { color: chartTheme().grid }, horzLines: { color: chartTheme().grid } },
      rightPriceScale: { borderColor: chartTheme().border },
      timeScale: { borderColor: chartTheme().border, rightOffset: 0, minBarSpacing: MIN_SPACING, maxBarSpacing: MAX_SPACING, fixLeftEdge: true, fixRightEdge: true, lockVisibleTimeRangeOnResize: true },
      handleScale: { axisPressedMouseMove: { time: true, price: false }, axisDoubleClickReset: { time: true, price: true } },
      crosshair: { mode: 0 },
    });
    const candle = chart.addSeries(CandlestickSeries, { upColor: UP, downColor: DOWN, borderUpColor: UP, borderDownColor: DOWN, wickUpColor: UP, wickDownColor: DOWN });
    candle.setData(bars.map((b) => ({ time: b.date as Time, open: b.open, high: b.high, low: b.low, close: b.close })));
    chart.subscribeCrosshairMove((param) => setHoverDate(param.time ? String(param.time) : null));
    api.current = { chart, candle, markers: createSeriesMarkers(candle, []), lines: [] };

    const el = ref.current;
    const guard = (e: WheelEvent) => {
      if (e.deltaY < 0 && chart.timeScale().options().barSpacing >= MAX_SPACING - 0.6) {
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    };
    el.addEventListener('wheel', guard, { capture: true, passive: false });
    const detachTip = attachCloseTip(el, chart, bars.map((b) => ({ time: b.date, close: b.close })));
    const unpin = pinCrosshairToClose(chart, candle, bars.map((b) => ({ time: b.date, close: b.close })));

    const stopRange = applyInitialRange([chart], el, bars.length);
    if (process.env.NODE_ENV !== 'production') (window as unknown as { __zysCharts?: IChartApi[] }).__zysCharts = [chart];

    return () => {
      stopRange();
      detachTip();
      unpin();
      el.removeEventListener('wheel', guard, true);
      api.current = null;
      chart.remove();
    };
  }, [bars]);

  useEffect(() => {
    const a = api.current;
    if (!a) return;
    a.lines.forEach((s) => a.chart.removeSeries(s));
    a.lines = [];
    if (!pattern) {
      a.markers.setMarkers([]);
      return;
    }

    const color = pattern.direction === '偏多' ? UP : pattern.direction === '偏空' ? DOWN : '#7f8c8d';
    for (const l of pattern.lines) {
      const s = a.chart.addSeries(LineSeries, { color: l.label === '頸線' ? '#e8a317' : '#2f7fc1', lineWidth: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
      s.setData([
        { time: l.from.date as Time, value: l.from.price },
        { time: l.to.date as Time, value: l.to.price },
      ]);
      a.lines.push(s);
    }
    // 關鍵轉折點連成折線,方便看出形狀
    const shape = a.chart.addSeries(LineSeries, { color: chartTheme().ink, lineWidth: 1, lineStyle: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
    shape.setData(pattern.points.map((p) => ({ time: p.date as Time, value: p.price })));
    a.lines.push(shape);

    const marks = pattern.points.map((p) => ({
      time: p.date as Time,
      position: p.type === 'high' ? ('aboveBar' as const) : ('belowBar' as const),
      shape: p.type === 'high' ? ('arrowDown' as const) : ('arrowUp' as const),
      color: chartTheme().ink,
      text: p.label,
    }));
    if (pattern.breakoutIndex !== null) {
      const up = pattern.direction === '偏多';
      marks.push({
        time: bars[pattern.breakoutIndex]!.date as Time,
        position: up ? ('belowBar' as const) : ('aboveBar' as const),
        shape: up ? ('arrowUp' as const) : ('arrowDown' as const),
        color,
        text: up ? '突破' : '跌破',
      });
    }
    a.markers.setMarkers(marks.sort((x, y) => (x.time as string).localeCompare(y.time as string)));
  }, [pattern, bars]);

  return (
    <ChartFrame title="價格形態">
      {(full) => (
    <div className="card overflow-hidden">
      <OhlcBar bars={bars} date={hoverDate} />
      <div className="flex flex-wrap gap-x-4 gap-y-1 py-0 pl-3 pr-24 pt-2 text-xs text-ink-soft">
        {[
          ['頸線 / 上緣 / 下緣', '#e8a317'],
          ['關鍵轉折連線', chartTheme().ink],
        ].map(([n, c]) => (
          <span key={n} className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-3" style={{ background: c }} />
            {n}
          </span>
        ))}
        <span className="text-ink-mute">頸線為黃色，三角形邊線為藍色</span>
      </div>
      <div ref={ref} style={{ height: full ? 'calc(100dvh - 270px)' : (phonePriceHeight() ?? mainChartHeight()) }} />
    </div>
      )}
    </ChartFrame>
  );
}
