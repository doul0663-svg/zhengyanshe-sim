'use client';

import {
  CandlestickSeries,
  ColorType,
  createChart,
  BaselineSeries,
  createSeriesMarkers,
  HistogramSeries,
  LineSeries,
  type IChartApi,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type LogicalRange,
  type SeriesDataItemTypeMap,
  type Time,
} from 'lightweight-charts';
import { chartTheme } from '@/lib/chartTheme';
import { useEffect, useRef, useState } from 'react';
import { kdBlunt, relativeLine, type PatternHit } from '@zys/shared';
import type { Bar } from '@zys/shared';
import type { ChartData, IndRow } from '@/lib/useChartData';
import { ChartFrame } from './ChartFrame';
import { OhlcBar } from './OhlcBar';
import { applyInitialRange, mainChartHeight, MAX_SPACING, MIN_SPACING, pinCrosshairToClose, subChartHeight, tickPrices, timeFmt } from '@/lib/chartConfig';
import { attachCloseTip } from '@/lib/closeTip';

const UP = '#d63a3a'; // 台股:紅漲
const DOWN = '#168a5c'; // 綠跌
const COLORS = { ma5: '#e8a317', ma10: '#2f7fc1', ma20: '#8e44ad', ma60: '#7f8c8d', bb: '#9aa7b8' };

type Pane = 'price' | 'rel' | 'macd' | 'kd' | 'rsi';

/** 出現頻率高、圖上只畫記號不寫名稱的型態 */
const QUIET_PATTERNS = new Set(['long_red', 'long_black', 'doji']);

/** 依型態命中與「隱藏的型態」產生圖上記號:偏多紅色向上箭頭(K 線下方)、偏空綠色向下箭頭(上方)、中性灰點 */
function buildMarkers(hits: PatternHit[], hidden: Set<string>) {
  return [...hits]
    .sort((a, b) => a.index - b.index)
    .flatMap((h) => {
      const shown = h.signals.filter((s) => !hidden.has(s.key));
      if (shown.length === 0) return [];
      const main = [...shown].sort((a, b) => b.strength - a.strength)[0]!;
      const extra = shown.length > 1 ? `+${shown.length - 1}` : '';
      return [
        {
          time: h.date as Time,
          position: main.direction === '偏多' ? ('belowBar' as const) : ('aboveBar' as const),
          shape: main.direction === '偏多' ? ('arrowUp' as const) : main.direction === '偏空' ? ('arrowDown' as const) : ('circle' as const),
          color: main.direction === '偏多' ? UP : main.direction === '偏空' ? DOWN : '#7f8c8d',
          // 出現太頻繁的型態只畫記號、不寫字,避免圖上文字互相蓋住;用上方的型態標籤篩選,或點一下看下方卡片
          text: QUIET_PATTERNS.has(main.key) && !extra ? '' : main.name + extra,
        },
      ];
    });
}

const HEIGHT: Record<Pane, number> = { price: 500, rel: 190, macd: 210, kd: 190, rsi: 190 };
/** 一般(非全螢幕)時的高度:主圖有指定就用指定的(手機窄版),否則依畫面高度;副圖手機較矮 */
const paneHeight = (p: Pane, priceHeight?: number): number => (p === 'price' ? (priceHeight ?? mainChartHeight()) : subChartHeight(HEIGHT[p]));
/** 全螢幕時各圖的高度(依畫面高度) */
const FULL_HEIGHT: Record<Pane, string> = { price: 'max(420px, 52vh)', rel: 'max(140px, 15vh)', macd: 'max(150px, 16vh)', kd: 'max(140px, 15vh)', rsi: 'max(140px, 15vh)' };
const TITLE: Record<Pane, string> = {
  price: '',
  rel: '相對大盤：個股 ÷ 加權指數（起點 = 100,線往上代表比大盤強）',
  macd: 'MACD (12, 26, 9)',
  kd: 'KD (9, 3, 3)',
  rsi: 'RSI (14)',
};

/**
 * 日 K 圖與技術指標副圖。所有圖表共用同一組日期(缺值以空白點補上),
 * 所以拖曳、縮放時各圖的時間軸會保持同步。
 */
export function StockCharts({
  data,
  panes,
  showBollinger = false,
  patternHits,
  hiddenKeys = [],
  onPickDate,
  indexClose,
  liveBar,
  priceHeight,
}: {
  data: ChartData;
  panes: Pane[];
  showBollinger?: boolean;
  /** 要在 K 線上標示的型態(需用 useMemo 維持引用穩定,否則圖表會重建) */
  patternHits?: PatternHit[];
  /** 圖上要隱藏的型態代號(切換時只更新記號,不會重建圖表,所以不影響縮放與拖曳位置) */
  hiddenKeys?: string[];
  /** 點擊圖表上某一天時回呼(日期 YYYY-MM-DD) */
  onPickDate?: (date: string) => void;
  /** 加權指數收盤價(已對齊 data.bars 的日期,缺的日子為 null);有值時在價格圖左側刻度疊加大盤線,並可搭配 'rel' 副圖 */
  indexClose?: (number | null)[] | null;
  /** 盤中即時組出的「今天這根」K 棒;有值時最新一根會跟著報價跳動(不重建圖表,縮放與位置不變) */
  liveBar?: Bar | null;
  /** 價格圖的高度(像素);沒給就用預設 500。手機首頁用較矮的圖,好讓下面的排行早點出現 */
  priceHeight?: number;
}) {
  const [hoverDate, setHoverDate] = useState<string | null>(null);
  const pickRef = useRef(onPickDate);
  pickRef.current = onPickDate;
  const markersRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const hiddenKey = [...hiddenKeys].sort().join(',');
  const hiddenRef = useRef(hiddenKey);
  hiddenRef.current = hiddenKey;
  const dirOf = (key: string) => data.statuses.find((s) => s.key === key)?.direction;
  const blunt = kdBlunt(data.ind.map((r) => r.k));
  // 父層每 3 秒會因報價更新重畫,傳進來的 panes 每次都是新陣列;
  // 以字串當依賴,內容沒變就不重建圖表,否則使用者拖曳、縮放的位置會被重設。
  const paneKey = panes.join(',');
  const refs = useRef<Partial<Record<Pane, HTMLDivElement | null>>>({});
  // 以內容算出 key:父層重畫時陣列是新的,內容沒變就不重建圖表
  const indexKey = indexClose ? `${indexClose.length}:${indexClose.filter((v) => v !== null).length}:${indexClose[indexClose.length - 1] ?? ''}` : '';
  const indexRef = useRef(indexClose);
  indexRef.current = indexClose;
  // 記住目前看的範圍:切換疊加大盤時圖表會重建,用它還原,避免縮放位置被重設
  const rangeRef = useRef<{ from: number; to: number; len: number } | null>(null);
  const candleRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  // 今天的日期一出現就要多留一個位置(各副圖補空白點),所以日期本身是重建圖表的條件;每次報價跳動則只更新那一根
  const liveDate = liveBar && liveBar.date > (data.bars[data.bars.length - 1]?.date ?? '') ? liveBar.date : '';
  const liveKey = liveBar ? `${liveBar.date}|${liveBar.open}|${liveBar.high}|${liveBar.low}|${liveBar.close}|${liveBar.volume}` : '';
  const liveRef = useRef(liveBar);
  liveRef.current = liveBar;

  useEffect(() => {
    const charts: IChartApi[] = [];
    const cleanups: (() => void)[] = [];
    const paneList = paneKey.split(',') as Pane[];
    const dates = [...data.bars.map((b) => b.date), ...(liveDate ? [liveDate] : [])];
    const indBy = new Map<string, IndRow>(data.ind.map((r) => [r.date, r]));

    // 缺值的日期以只有 time 的空白點補上,維持各圖索引一致
    const line = (pick: (r: IndRow) => number | null) =>
      dates.map((d) => {
        const v = indBy.get(d) ? pick(indBy.get(d)!) : null;
        return v === null ? { time: d as Time } : { time: d as Time, value: v };
      }) as SeriesDataItemTypeMap['Line'][];

    const base = (el: HTMLDivElement, h: number) =>
      createChart(el, {
        autoSize: true,
        localization: { timeFormatter: timeFmt, tickmarksPriceFormatter: tickPrices },
        height: h,
        layout: { background: { type: ColorType.Solid, color: chartTheme().bg }, textColor: chartTheme().text, fontFamily: 'var(--font-mono), monospace', fontSize: 11 },
        grid: { vertLines: { color: chartTheme().grid }, horzLines: { color: chartTheme().grid } },
        rightPriceScale: { borderColor: chartTheme().border },
        // 極限一律用圖表原生設定,碰到就固定在極限,不會彈回:
        // - 縮小:一根 K 線最窄 2.5px(約能看完整一年)
        // - 放大:一根 K 線最寬 24px
        // - 左右:不能拖出第一根或最後一根 K 線之外
        timeScale: { borderColor: chartTheme().border, rightOffset: 0, minBarSpacing: MIN_SPACING, maxBarSpacing: MAX_SPACING, fixLeftEdge: true, fixRightEdge: true, lockVisibleTimeRangeOnResize: true },
        handleScale: { axisPressedMouseMove: { time: true, price: false }, axisDoubleClickReset: { time: true, price: true } },
        crosshair: { mode: 1 },
      });

    for (const pane of paneList) {
      const el = refs.current[pane];
      if (!el) continue;
      const chart = base(el, paneHeight(pane, priceHeight));
      charts.push(chart);

      // 已放大到上限還繼續往前滾:直接擋掉,否則圖表會在極限處一邊停住一邊緩慢漂移
      const guard = (e: WheelEvent) => {
        if (e.deltaY < 0 && chart.timeScale().options().barSpacing >= MAX_SPACING - 0.6) {
          e.stopImmediatePropagation();
          e.preventDefault();
        }
      };
      el.addEventListener('wheel', guard, { capture: true, passive: false });
      cleanups.push(() => el.removeEventListener('wheel', guard, true));

      if (pane === 'price') {
        const candle = chart.addSeries(CandlestickSeries, {
          upColor: UP, downColor: DOWN, borderUpColor: UP, borderDownColor: DOWN, wickUpColor: UP, wickDownColor: DOWN,
        });
        candle.setData(data.bars.map((b) => ({ time: b.date as Time, open: b.open, high: b.high, low: b.low, close: b.close })));
        candleRef.current = candle;
        if (process.env.NODE_ENV !== 'production') (window as unknown as { __zysCandle?: unknown }).__zysCandle = candle;

        // 型態記號
        if (patternHits && patternHits.length > 0) {
          const hidden = new Set(hiddenRef.current ? hiddenRef.current.split(',') : []);
          markersRef.current = createSeriesMarkers(candle, buildMarkers(patternHits, hidden));
        }
        chart.subscribeClick((param) => {
          if (param.time && pickRef.current) pickRef.current(String(param.time));
        });
        chart.subscribeCrosshairMove((param) => setHoverDate(param.time ? String(param.time) : null));
        cleanups.push(attachCloseTip(el, chart, data.bars.map((b) => ({ time: b.date, close: b.close }))));
        chart.applyOptions({ crosshair: { mode: 0 } });
        cleanups.push(pinCrosshairToClose(chart, candle, data.bars.map((b) => ({ time: b.date, close: b.close }))));

        (['ma5', 'ma10', 'ma20', 'ma60'] as const).forEach((k) => {
          const s = chart.addSeries(LineSeries, { color: COLORS[k], lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, autoscaleInfoProvider: () => null });
          s.setData(line((r) => r[k]));
        });
        if (showBollinger) {
          for (const k of ['bb_upper', 'bb_lower'] as const) {
            const s = chart.addSeries(LineSeries, { color: COLORS.bb, lineWidth: 1, lineStyle: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, autoscaleInfoProvider: () => null });
            s.setData(line((r) => r[k]));
          }
        }

        // 疊加加權指數:放在左側刻度,和個股價格各用各的刻度,比較的是走勢形狀
        if (indexRef.current) {
          chart.applyOptions({ leftPriceScale: { visible: true, borderColor: chartTheme().border } });
          const idx = chart.addSeries(LineSeries, { color: chartTheme().slate, lineWidth: 2, priceScaleId: 'left', priceLineVisible: false, lastValueVisible: true, crosshairMarkerVisible: false });
          idx.setData(dates.map((d, i) => { const v = indexRef.current![i] ?? null; return v === null ? { time: d as Time } : { time: d as Time, value: v }; }) as SeriesDataItemTypeMap['Line'][]);
        }

        const vol = chart.addSeries(HistogramSeries, { priceFormat: { type: 'volume' }, priceScaleId: 'vol', lastValueVisible: false, priceLineVisible: false, visible: data.bars.some((b) => b.volume > 0) });
        chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
        vol.setData(data.bars.map((b) => ({ time: b.date as Time, value: b.volume, color: b.close >= b.open ? `${UP}88` : `${DOWN}88` })));
        volRef.current = vol;
        // 價格軸下方留出成交量的位置,最低價的標示才不會壓到成交量柱
        chart.priceScale('right').applyOptions({ scaleMargins: { top: 0.16, bottom: 0.24 } });

        // 可視範圍內的最高/最低價標示:標籤加箭頭指向那根 K 棒;拖曳或縮放後自動重算
        el.style.position = 'relative'; // 標示的座標以圖表容器為準
        const mk = (color: string) => {
          const label = document.createElement('div');
          label.style.cssText = 'position:absolute;z-index:3;pointer-events:none;font-size:11px;line-height:1;font-weight:700;white-space:nowrap;padding:3px 5px;border-radius:3px;background:' + color + ';color:#fff;display:none';
          const arrow = document.createElement('div');
          arrow.style.cssText = 'position:absolute;z-index:3;pointer-events:none;width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;display:none';
          el.appendChild(label);
          el.appendChild(arrow);
          return { label, arrow, color };
        };
        const hiM = mk(UP);
        const loM = mk(DOWN);
        const bars = data.bars;
        const place = (m: ReturnType<typeof mk>, text: string, date: string, price: number, above: boolean) => {
          const x = chart.timeScale().timeToCoordinate(date as Time);
          const y = candle.priceToCoordinate(price);
          if (x === null || y === null) { m.label.style.display = 'none'; m.arrow.style.display = 'none'; return; }
          m.label.textContent = text;
          m.label.style.display = 'block';
          m.arrow.style.display = 'block';
          const w = m.label.offsetWidth, h = m.label.offsetHeight;
          const maxLeft = el.clientWidth - 62 - w; // 右側價格軸不要蓋住
          m.label.style.left = Math.max(2, Math.min(maxLeft, x - w / 2)) + 'px';
          const a = m.arrow.style;
          if (above) {
            // 最高價:標籤在上方,箭頭朝下指向最高點
            a.left = x - 5 + 'px';
            a.top = Math.max(h + 2, y - 8) + 'px';
            a.borderLeft = '5px solid transparent'; a.borderRight = '5px solid transparent';
            a.borderTop = '7px solid ' + m.color; a.borderBottom = '0';
            m.label.style.top = Math.max(2, y - 8 - h) + 'px';
          } else if (x + 12 + w < el.clientWidth - 62) {
            // 最低價:標籤放在最低點的右側,箭頭朝左指向最低點(不會壓到下方的成交量)
            a.left = x + 4 + 'px';
            a.top = y - 5 + 'px';
            a.borderTop = '5px solid transparent'; a.borderBottom = '5px solid transparent';
            a.borderRight = '7px solid ' + m.color; a.borderLeft = '0';
            m.label.style.left = x + 11 + 'px';
            m.label.style.top = y - h / 2 + 'px';
          } else {
            // 右邊放不下就放左側,箭頭朝右
            a.left = x - 11 + 'px';
            a.top = y - 5 + 'px';
            a.borderTop = '5px solid transparent'; a.borderBottom = '5px solid transparent';
            a.borderLeft = '7px solid ' + m.color; a.borderRight = '0';
            m.label.style.left = Math.max(2, x - 11 - w) + 'px';
            m.label.style.top = y - h / 2 + 'px';
          }
        };
        const refresh = () => {
          const r = chart.timeScale().getVisibleLogicalRange();
          if (!r || bars.length === 0) return;
          const lo = Math.max(0, Math.ceil(r.from)), hi = Math.min(bars.length - 1, Math.floor(r.to));
          if (hi < lo) return;
          let mx = bars[lo]!, mn = bars[lo]!;
          for (let i = lo; i <= hi; i++) { if (bars[i]!.high > mx.high) mx = bars[i]!; if (bars[i]!.low < mn.low) mn = bars[i]!; }
          place(hiM, '最高 ' + mx.high.toLocaleString('zh-TW'), mx.date, mx.high, true);
          place(loM, '最低 ' + mn.low.toLocaleString('zh-TW'), mn.date, mn.low, false);
        };
        const later = () => { requestAnimationFrame(() => requestAnimationFrame(refresh)); setTimeout(refresh, 120); setTimeout(refresh, 500); };
        chart.timeScale().subscribeVisibleLogicalRangeChange(later);
        el.addEventListener('wheel', later, { passive: true });
        el.addEventListener('pointerup', later);
        later();
        cleanups.push(() => { el.removeEventListener('wheel', later); el.removeEventListener('pointerup', later); hiM.label.remove(); hiM.arrow.remove(); loM.label.remove(); loM.arrow.remove(); });
      }

      if (pane === 'rel' && indexRef.current) {
        const rel = relativeLine(data.bars.map((b) => b.close), indexRef.current);
        const s = chart.addSeries(LineSeries, { color: '#c2410c', lineWidth: 2, priceLineVisible: false, lastValueVisible: true });
        s.setData(dates.map((d, i) => (rel[i] === null ? { time: d as Time } : { time: d as Time, value: rel[i] as number })) as SeriesDataItemTypeMap['Line'][]);
        s.createPriceLine({ price: 100, color: '#b8c2cf', lineStyle: 2, lineWidth: 1, axisLabelVisible: true, title: '' });
      }

      if (pane === 'macd') {
        const hist = chart.addSeries(HistogramSeries, { priceLineVisible: false, lastValueVisible: false });
        hist.setData(
          dates.map((d) => {
            const v = indBy.get(d)?.macd_hist ?? null;
            return v === null ? { time: d as Time } : { time: d as Time, value: v, color: v >= 0 ? `${UP}99` : `${DOWN}99` };
          }) as SeriesDataItemTypeMap['Histogram'][],
        );
        chart.addSeries(LineSeries, { color: '#2f7fc1', lineWidth: 1, priceLineVisible: false, lastValueVisible: false }).setData(line((r) => r.dif));
        chart.addSeries(LineSeries, { color: '#e8a317', lineWidth: 1, priceLineVisible: false, lastValueVisible: false }).setData(line((r) => r.dea));
      }

      if (pane === 'kd') {
        // 超買超賣填色(照三竹股市的畫法):K 值高於 80 的部分,在 K 線與 80 線之間填紅色;低於 20 的部分,在 K 線與 20 線之間填綠色。
        // 用兩條「基準線」圖層只畫填色(線本身透明),K 線與 D 線仍照原樣畫在上面。
        const none = 'rgba(0,0,0,0)';
        const fillHigh = chart.addSeries(BaselineSeries, { baseValue: { type: 'price', price: 80 }, topLineColor: none, bottomLineColor: none, topFillColor1: `${UP}8c`, topFillColor2: `${UP}8c`, bottomFillColor1: none, bottomFillColor2: none, lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
        fillHigh.setData(line((r) => r.k) as SeriesDataItemTypeMap['Baseline'][]);
        const fillLow = chart.addSeries(BaselineSeries, { baseValue: { type: 'price', price: 20 }, topLineColor: none, bottomLineColor: none, topFillColor1: none, topFillColor2: none, bottomFillColor1: `${DOWN}8c`, bottomFillColor2: `${DOWN}8c`, lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
        fillLow.setData(line((r) => r.k) as SeriesDataItemTypeMap['Baseline'][]);
        const k = chart.addSeries(LineSeries, { color: '#2f7fc1', lineWidth: 1, priceLineVisible: false, lastValueVisible: false });
        k.setData(line((r) => r.k));
        chart.addSeries(LineSeries, { color: '#e8a317', lineWidth: 1, priceLineVisible: false, lastValueVisible: false }).setData(line((r) => r.d));
        k.createPriceLine({ price: 80, color: '#b8c2cf', lineStyle: 2, lineWidth: 1, axisLabelVisible: true, title: '' });
        k.createPriceLine({ price: 20, color: '#b8c2cf', lineStyle: 2, lineWidth: 1, axisLabelVisible: true, title: '' });
      }

      if (pane === 'rsi') {
        const r = chart.addSeries(LineSeries, { color: '#8e44ad', lineWidth: 1, priceLineVisible: false, lastValueVisible: false });
        r.setData(line((x) => x.rsi14));
        r.createPriceLine({ price: 70, color: '#b8c2cf', lineStyle: 2, lineWidth: 1, axisLabelVisible: true, title: '' });
        r.createPriceLine({ price: 30, color: '#b8c2cf', lineStyle: 2, lineWidth: 1, axisLabelVisible: true, title: '' });
      }
    }

    // 預設依圖表寬度顯示最近幾根(最後一根貼齊右緣);可縮放、可往左拖曳看更早。
    // 切換全螢幕等重建時,沿用使用者原本看的範圍。
    const saved = rangeRef.current;
    const keep = saved && saved.len === dates.length ? ({ from: saved.from, to: saved.to } as unknown as LogicalRange) : undefined;
    cleanups.push(applyInitialRange(charts, refs.current[paneList[0]!], dates.length, keep));

    // 僅開發模式:讓自動化測試能讀取圖表狀態
    if (process.env.NODE_ENV !== 'production') (window as unknown as { __zysCharts?: IChartApi[] }).__zysCharts = charts;

    // 時間軸同步
    let syncing = false;
    charts.forEach((src) => {
      src.timeScale().subscribeVisibleLogicalRangeChange((range) => {
        if (syncing || !range) return;
        rangeRef.current = { from: range.from as number, to: range.to as number, len: dates.length };
        syncing = true;
        charts.forEach((dst) => dst !== src && dst.timeScale().setVisibleLogicalRange(range));
        syncing = false;
      });
    });

    return () => {
      candleRef.current = null;
      volRef.current = null;
      markersRef.current = null;
      cleanups.forEach((fn) => fn());
      charts.forEach((c) => c.remove());
    };
  }, [data, paneKey, showBollinger, patternHits, indexKey, liveDate]);

  // 即時 K 棒:每次報價跳動只更新最後一根(candle.update 會新增或覆蓋同一天),不會重建圖表
  useEffect(() => {
    const b = liveRef.current;
    if (!b || !candleRef.current) return;
    candleRef.current.update({ time: b.date as Time, open: b.open, high: b.high, low: b.low, close: b.close });
    volRef.current?.update({ time: b.date as Time, value: b.volume, color: b.close >= b.open ? `${UP}88` : `${DOWN}88` });
  }, [liveKey, data, paneKey, showBollinger, patternHits, indexKey, liveDate]);

  useEffect(() => {
    if (!markersRef.current || !patternHits) return;
    markersRef.current.setMarkers(buildMarkers(patternHits, new Set(hiddenKey ? hiddenKey.split(',') : [])));
  }, [hiddenKey, patternHits]);

  return (
    <ChartFrame title="K 線圖與技術指標">
      {(full) => (
    <div className="card overflow-hidden">
      {panes.map((p, i) => (
        <div key={p} className={i > 0 ? 'border-t border-line' : ''}>
          {p === 'price' && <OhlcBar bars={liveDate && liveBar ? [...data.bars, liveBar] : data.bars} date={hoverDate} />}
          {p === 'price' ? (
            <Legend items={[['MA5', COLORS.ma5], ['MA10', COLORS.ma10], ['MA20', COLORS.ma20], ['MA60', COLORS.ma60], ...(showBollinger ? ([['布林通道', COLORS.bb]] as [string, string][]) : []), ...(indexClose ? ([['加權指數（左側刻度）', chartTheme().slate]] as [string, string][]) : [])]} />
          ) : (
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 pt-2 text-xs text-ink-mute [&>*]:whitespace-nowrap">
              <span>{TITLE[p]}</span>
              {p !== 'rel' && <DirBadge dir={dirOf(p === 'macd' ? 'macd' : p === 'kd' ? 'kd' : 'rsi')} />}
              {p === 'kd' && blunt.state && (
                <span className="rounded bg-warn-soft px-1.5 py-0.5 text-warn" title="K 值連續 3 日以上停在極端區，此時超買、超賣訊號失效">
                  {blunt.state}中 {blunt.days} 日
                </span>
              )}
              {p === 'kd' && (
                <span className="inline-flex items-center gap-1.5 text-ink-mute" title="K 值高於 80 的部分填紅色、低於 20 的部分填綠色。連續 3 日以上才叫鈍化（台灣常見說法，沒有公定標準）；鈍化本身不代表轉強或轉弱。">
                  <i className="inline-block h-2.5 w-3 rounded-sm" style={{ background: `${UP}8c` }} aria-hidden="true" />
                  K＞80
                  <i className="inline-block h-2.5 w-3 rounded-sm" style={{ background: `${DOWN}8c` }} aria-hidden="true" />
                  K＜20
                </span>
              )}
            </p>
          )}
          <div ref={(el) => { refs.current[p] = el; }} style={{ height: full ? (panes.length === 1 ? 'calc(100dvh - 240px)' : FULL_HEIGHT[p]) : paneHeight(p, priceHeight) }} />
        </div>
      ))}
    </div>
      )}
    </ChartFrame>
  );
}

function DirBadge({ dir }: { dir: string | undefined }) {
  if (!dir) return null;
  const cls = dir === '偏多' ? 'bg-danger-soft text-up' : dir === '偏空' ? 'bg-down-soft text-down' : 'bg-paper text-ink-soft';
  return <span className={`rounded px-1.5 py-0.5 ${cls}`}>{dir}</span>;
}

function Legend({ items }: { items: [string, string][] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 py-0 pl-3 pr-24 pt-2 text-xs text-ink-soft">
      {items.map(([name, color]) => (
        <span key={name} className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-3" style={{ background: color }} />
          {name}
        </span>
      ))}
    </div>
  );
}
