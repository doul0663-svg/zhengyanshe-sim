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
import type { FundamentalData } from '@/lib/useFundamentalData';
import { ChartFrame } from './ChartFrame';
import { applyInitialRange, MAX_SPACING, MIN_SPACING, monthFmt, timeFmt } from '@/lib/chartConfig';

const UP = '#d63a3a';
const DOWN = '#168a5c';

const baseOptions = (height: number) => ({
  autoSize: true,
  height,
  layout: { background: { type: ColorType.Solid, color: chartTheme().bg }, textColor: chartTheme().text, fontFamily: 'var(--font-mono), monospace', fontSize: 11 },
  grid: { vertLines: { color: chartTheme().grid }, horzLines: { color: chartTheme().grid } },
  rightPriceScale: { borderColor: chartTheme().border },
  timeScale: { borderColor: chartTheme().border, rightOffset: 0, minBarSpacing: MIN_SPACING, maxBarSpacing: MAX_SPACING, fixLeftEdge: true, fixRightEdge: true, lockVisibleTimeRangeOnResize: true },
  handleScale: { axisPressedMouseMove: { time: true, price: false }, axisDoubleClickReset: { time: true, price: true } },
  crosshair: { mode: 1 as const },
  localization: { timeFormatter: timeFmt },
});

/** 已放大到上限還繼續往前滾:擋掉,避免圖表在極限處緩慢漂移。 */
function wheelGuard(el: HTMLElement, chart: IChartApi) {
  const guard = (e: WheelEvent) => {
    if (e.deltaY < 0 && chart.timeScale().options().barSpacing >= MAX_SPACING - 0.6) {
      e.stopImmediatePropagation();
      e.preventDefault();
    }
  };
  el.addEventListener('wheel', guard, { capture: true, passive: false });
  return () => el.removeEventListener('wheel', guard, true);
}

const point = (date: string, v: number | null) => (v === null ? { time: date as Time } : { time: date as Time, value: v });

/**
 * 本益比河流圖:收盤價,以及「近四季 EPS × 過去一年本益比的 20% / 50% / 80% 百分位」三條帶;
 * 下方一格是近四季 EPS(滾動合計,由收盤價 ÷ 本益比反推)。兩格時間軸同步。
 */
export function RiverChart({ data }: { data: FundamentalData }) {
  const riverRef = useRef<HTMLDivElement>(null);
  const epsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!riverRef.current || !epsRef.current) return;
    const charts: IChartApi[] = [];
    const cleanups: (() => void)[] = [];

    const river = createChart(riverRef.current, baseOptions(320));
    const eps = createChart(epsRef.current, baseOptions(110));
    charts.push(river, eps);
    cleanups.push(wheelGuard(riverRef.current, river), wheelGuard(epsRef.current, eps));

    const opts = { priceLineVisible: false, lastValueVisible: true, crosshairMarkerVisible: false };
    river.addSeries(LineSeries, { ...opts, color: chartTheme().ink, lineWidth: 2 }).setData(data.series.map((s) => point(s.date, s.close)) as SeriesDataItemTypeMap['Line'][]);
    if (data.bands) {
      const dashed = { ...opts, lineWidth: 1 as const, lineStyle: 2 as const };
      river.addSeries(LineSeries, { ...dashed, color: '#2f7fc1' }).setData(data.bands.map((b) => point(b.date, b.low)) as SeriesDataItemTypeMap['Line'][]);
      river.addSeries(LineSeries, { ...dashed, color: '#8e44ad' }).setData(data.bands.map((b) => point(b.date, b.mid)) as SeriesDataItemTypeMap['Line'][]);
      river.addSeries(LineSeries, { ...dashed, color: '#e8a317' }).setData(data.bands.map((b) => point(b.date, b.high)) as SeriesDataItemTypeMap['Line'][]);
    }
    eps.addSeries(LineSeries, { ...opts, color: '#168a5c', lineWidth: 2 }).setData(data.epsTtmSeries.map((s) => point(s.date, s.value)) as SeriesDataItemTypeMap['Line'][]);

    cleanups.push(applyInitialRange(charts, riverRef.current, data.series.length));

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
  }, [data]);

  return (
    <ChartFrame title="本益比河流圖">
      {(full) => (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap gap-x-4 gap-y-1 py-0 pl-3 pr-24 pt-2 text-xs text-ink-soft">
        {[['收盤價', chartTheme().ink], ...(data.bands ? ([['保守（P20）', '#2f7fc1'], ['中性（P50）', '#8e44ad'], ['樂觀（P80）', '#e8a317']] as [string, string][]) : [])].map(([n, c]) => (
          <span key={n} className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-3" style={{ background: c }} />
            {n}
          </span>
        ))}
      </div>
      <div ref={riverRef} style={{ height: full ? '62vh' : 320 }} />
      <div className="border-t border-line">
        <p className="px-3 pt-2 text-xs text-ink-mute">近四季 EPS（滾動合計，元）</p>
        <div ref={epsRef} style={{ height: full ? '24vh' : 110 }} />
      </div>
    </div>
      )}
    </ChartFrame>
  );
}

/** 近 12 個月營收長條圖(單位:億元),年增率為正是紅、為負是綠。 */
export function RevenueChart({ data }: { data: FundamentalData }) {
  const ref = useRef<HTMLDivElement>(null);
  const rows = data.revenue.slice(-12);

  useEffect(() => {
    if (!ref.current || rows.length === 0) return;
    const chart = createChart(ref.current, {
      ...baseOptions(200),
      localization: { timeFormatter: monthFmt },
      timeScale: { borderColor: chartTheme().border, rightOffset: 0, fixLeftEdge: true, fixRightEdge: true, timeVisible: false },
      handleScale: false,
      handleScroll: false,
    });
    const s = chart.addSeries(HistogramSeries, { priceLineVisible: false, lastValueVisible: false, priceFormat: { type: 'price', precision: 0, minMove: 1 } });
    s.setData(
      rows.map((r) => ({
        time: `${r.yearMonth}-01` as Time,
        value: r.revenue / 100_000, // 千元 → 億元
        color: r.yoy !== null && r.yoy < 0 ? `${DOWN}cc` : `${UP}cc`,
      })),
    );
    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [data, rows.length]);

  return (
    <div className="card overflow-hidden">
      <p className="px-3 pt-2 text-xs text-ink-mute">月營收（億元）· 紅：年增 ≥ 0、綠：年減</p>
      <div ref={ref} style={{ height: 200 }} />
    </div>
  );
}
