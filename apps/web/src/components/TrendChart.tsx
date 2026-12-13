'use client';

import {
  CandlestickSeries,
  ColorType,
  createChart,
  createSeriesMarkers,
  LineSeries,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type Time,
} from 'lightweight-charts';
import { chartTheme } from '@/lib/chartTheme';
import { isDark } from '@/lib/theme';
import { useEffect, useRef, useState } from 'react';
import type { Bar, Level, Pivot, RegressionChannel } from '@zys/shared';
import { ChartFrame } from './ChartFrame';
import { OhlcBar } from './OhlcBar';
import { applyInitialRange, mainChartHeight, MAX_SPACING, MIN_SPACING, phonePriceHeight, pinCrosshairToClose, tickPrices, timeFmt } from '@/lib/chartConfig';
import { attachCloseTip } from '@/lib/closeTip';

const UP = '#d63a3a';
const DOWN = '#168a5c';

interface Props {
  bars: Bar[];
  pivots: Pivot[];
  levels: Level[];
  channel: RegressionChannel | null;
  showZigzag: boolean;
  showLevels: boolean;
  showChannel: boolean;
}

const fmt = (n: number) => n.toLocaleString('zh-TW', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * 轉折點、支撐壓力線與線性迴歸通道。圖表只建立一次;切換敏感度、通道天數與顯示項目時,
 * 只更新資料與線條,不會重建圖表,所以不會重設縮放與拖曳位置。
 */
/** 轉折線顏色:深夜用半透明淺灰、淺色用半透明深藍灰(原本純白/純黑太搶眼) */
const zigColor = (alpha = 0.5) => (isDark() ? `rgba(203,213,225,${alpha})` : `rgba(30,41,59,${alpha})`);

export function TrendChart({ bars, pivots, levels, channel, showZigzag, showLevels, showChannel }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [hoverDate, setHoverDate] = useState<string | null>(null);
  const api = useRef<{
    chart: IChartApi;
    candle: ISeriesApi<'Candlestick'>;
    zig: ISeriesApi<'Line'>;
    mid: ISeriesApi<'Line'>;
    up: ISeriesApi<'Line'>;
    low: ISeriesApi<'Line'>;
    markers: ISeriesMarkersPluginApi<Time>;
    lines: IPriceLine[];
  } | null>(null);

  // 建立圖表(只在 K 線資料改變時)
  useEffect(() => {
    if (!ref.current) return;
    const chart = createChart(ref.current, {
      autoSize: true,
      localization: { timeFormatter: timeFmt, tickmarksPriceFormatter: tickPrices },
      height: 420,
      layout: { background: { type: ColorType.Solid, color: chartTheme().bg }, textColor: chartTheme().text, fontFamily: 'var(--font-mono), monospace', fontSize: 11 },
      grid: { vertLines: { color: chartTheme().grid }, horzLines: { color: chartTheme().grid } },
      rightPriceScale: { borderColor: chartTheme().border },
      timeScale: { borderColor: chartTheme().border, rightOffset: 0, minBarSpacing: MIN_SPACING, maxBarSpacing: MAX_SPACING, fixLeftEdge: true, fixRightEdge: true, lockVisibleTimeRangeOnResize: true },
      handleScale: { axisPressedMouseMove: { time: true, price: false }, axisDoubleClickReset: { time: true, price: true } },
      crosshair: { mode: 0 },
    });
    const candle = chart.addSeries(CandlestickSeries, { upColor: UP, downColor: DOWN, borderUpColor: UP, borderDownColor: DOWN, wickUpColor: UP, wickDownColor: DOWN });
    candle.setData(bars.map((b) => ({ time: b.date as Time, open: b.open, high: b.high, low: b.low, close: b.close })));
    const line = (color: string, width: 1 | 2, dashed = false) =>
      chart.addSeries(LineSeries, { color, lineWidth: width, lineStyle: dashed ? 2 : 0, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
    const zig = line(zigColor(), 2); // 半透明:看得到轉折,但不會比 K 線還搶眼
    const mid = line('#8e44ad', 1, true);
    const up = line('#2f7fc1', 1);
    const low = line('#2f7fc1', 1);
    chart.subscribeCrosshairMove((param) => setHoverDate(param.time ? String(param.time) : null));
    const markers = createSeriesMarkers(candle, []);
    api.current = { chart, candle, zig, mid, up, low, markers, lines: [] };

    // 已放大到上限還繼續往前滾:擋掉,避免在極限處緩慢漂移
    const guard = (e: WheelEvent) => {
      if (e.deltaY < 0 && chart.timeScale().options().barSpacing >= MAX_SPACING - 0.6) {
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    };
    ref.current.addEventListener('wheel', guard, { capture: true, passive: false });
    const el = ref.current;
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

  // 更新轉折線與記號
  useEffect(() => {
    const a = api.current;
    if (!a) return;
    a.zig.applyOptions({ visible: showZigzag });
    a.zig.setData(pivots.map((p) => ({ time: p.date as Time, value: p.price })));
    a.markers.setMarkers(
      showZigzag
        ? pivots.map((p) => ({
            time: p.date as Time,
            position: p.type === 'high' ? ('aboveBar' as const) : ('belowBar' as const),
            shape: p.type === 'high' ? ('arrowDown' as const) : ('arrowUp' as const),
            color: p.confirmed ? zigColor(0.8) : chartTheme().dim,
            text: p.confirmed ? '' : '未確認',
          }))
        : [],
    );
  }, [pivots, showZigzag]);

  // 更新支撐壓力線
  useEffect(() => {
    const a = api.current;
    if (!a) return;
    a.lines.forEach((l) => a.candle.removePriceLine(l));
    a.lines = showLevels
      ? levels.map((l) =>
          a.candle.createPriceLine({
            price: l.price,
            // 線條淡化、不在圖裡畫文字標籤(原本的「壓力 2,515(碰 3 次)」會蓋住最右邊的 K 棒);價位在右側刻度,碰觸次數看下方表格
            color: l.kind === '壓力' ? '#e8a31799' : '#0e9aa799',
            lineWidth: 1,
            lineStyle: 3,
            axisLabelVisible: true,
            title: '',
          }),
        )
      : [];
  }, [levels, showLevels]);

  // 更新迴歸通道
  useEffect(() => {
    const a = api.current;
    if (!a) return;
    for (const s of [a.mid, a.up, a.low]) s.applyOptions({ visible: showChannel });
    if (!channel) {
      for (const s of [a.mid, a.up, a.low]) s.setData([]);
      return;
    }
    const dates = bars.slice(channel.startIndex).map((b) => b.date as Time);
    a.mid.setData(dates.map((t, i) => ({ time: t, value: channel.mid[i]! })));
    a.up.setData(dates.map((t, i) => ({ time: t, value: channel.upper[i]! })));
    a.low.setData(dates.map((t, i) => ({ time: t, value: channel.lower[i]! })));
  }, [channel, showChannel, bars]);

  return (
    <ChartFrame title="轉折點、支撐壓力與趨勢通道">
      {(full) => (
    <div className="card overflow-hidden">
      <OhlcBar bars={bars} date={hoverDate} />
      <div className="flex flex-wrap gap-x-4 gap-y-1 py-0 pl-3 pr-24 pt-2 text-xs text-ink-soft">
        {[
          ['轉折線（ZigZag）', zigColor()],
          ['迴歸線', '#8e44ad'],
          ['通道上下軌（±2 標準差）', '#2f7fc1'],
          ['壓力價位（價位見右側刻度與下方表格）', '#e8a317'],
          ['支撐價位', '#0e9aa7'],
        ].map(([n, c]) => (
          <span key={n} className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-3" style={{ background: c }} />
            {n}
          </span>
        ))}
      </div>
      <div ref={ref} style={{ height: full ? 'calc(100dvh - 270px)' : (phonePriceHeight() ?? mainChartHeight()) }} />
    </div>
      )}
    </ChartFrame>
  );
}
