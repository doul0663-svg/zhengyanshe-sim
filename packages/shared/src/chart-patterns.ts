import type { Bar } from './indicators';
import type { Direction } from './signals';
import { zigzag, type Pivot } from './trendlines';

/**
 * 價格形態自動辨識:W 底(雙重底)、M 頭(雙重頂)、頭肩頂、頭肩底、三角收斂(對稱/上升/下降)。
 *
 * 形態的名稱與基本形狀來自技術分析教科書(例如 Thomas Bulkowski《Encyclopedia of Chart Patterns》),
 * 但教科書只有形狀描述,沒有公定的數字門檻。下面的門檻是本專案的選擇,全部寫成常數並附在畫面說明裡,
 * 沒有經過嚴格回測;辨識結果是「符合這組定義」,不是「保證會發生什麼」。
 *
 * 辨識只使用已確認的 ZigZag 轉折點(最後一個未確認的極值不使用),因此偵測時不會偷看未來。
 */
export const CP = {
  /** ZigZag 轉折門檻:價格反向走 5% 才確認一個轉折 */
  zigzagThreshold: 0.05,
  /** 雙重底/頂:兩個底(頂)價差在 3% 內 */
  doubleTolerance: 0.03,
  /** 雙重底/頂:兩底之間的反彈(兩頭之間的回檔)幅度至少 7% */
  doubleMinDepth: 0.07,
  /** 雙重底/頂:兩個底(頂)的間隔 10 ~ 80 根 K 線 */
  doubleMinSpacing: 10,
  doubleMaxSpacing: 80,
  /** 頭肩:頭部比兩肩至少高(低)3%、兩肩高度差在 10% 內、兩個頸線低點(高點)差在 10% 內 */
  headMargin: 0.03,
  shoulderTolerance: 0.1,
  neckTolerance: 0.1,
  /** 頭肩:左肩到右肩至少 20 根 K 線 */
  hsMinSpan: 20,
  /** 三角形:水平邊的容許誤差 1.5%、斜邊至少變動 1%、跨度至少 15 根、最後轉折離現在不超過 25 根、頂點在 3 倍跨度內 */
  flatTolerance: 0.015,
  slopeMinChange: 0.01,
  triMinSpan: 15,
  triMaxAge: 25,
  triApexFactor: 3,
  /** 只回報最後一個關鍵轉折在最近 90 根以內的形態 */
  maxAge: 90,
  /** 前導趨勢:底部形態前 60 根內要有比底部高 7% 以上的高點(頂部形態相反) */
  priorLookback: 60,
} as const;

export type ChartPatternKey = 'double_bottom' | 'double_top' | 'hs_top' | 'hs_bottom' | 'tri_sym' | 'tri_asc' | 'tri_desc';

export interface PricePoint {
  index: number;
  date: string;
  price: number;
}

export interface PatternLine {
  label: string;
  from: PricePoint;
  to: PricePoint;
}

export interface ChartPattern {
  key: ChartPatternKey;
  name: string;
  direction: Direction;
  status: '形成中' | '已突破';
  /** 形態的第一個、最後一個關鍵轉折的 K 線索引 */
  startIndex: number;
  endIndex: number;
  /** 突破(跌破)頸線或邊線的那一根 K 線索引;尚未突破為 null */
  breakoutIndex: number | null;
  /** 關鍵轉折點;type 是高點或低點(畫圖時決定箭頭放在 K 線上方或下方) */
  points: (PricePoint & { label: string; type: 'high' | 'low' })[];
  lines: PatternLine[];
}

const NAMES: Record<ChartPatternKey, string> = {
  double_bottom: 'W 底(雙重底)',
  double_top: 'M 頭(雙重頂)',
  hs_top: '頭肩頂',
  hs_bottom: '頭肩底',
  tri_sym: '對稱三角收斂',
  tri_asc: '上升三角形',
  tri_desc: '下降三角形',
};

/** 直線在某根 K 線索引上的價格(線性內插/外插)。 */
export function lineAt(l: { from: PricePoint; to: PricePoint }, index: number): number {
  if (l.to.index === l.from.index) return l.from.price;
  return l.from.price + ((l.to.price - l.from.price) * (index - l.from.index)) / (l.to.index - l.from.index);
}

const pt = (p: Pivot): PricePoint => ({ index: p.index, date: p.date, price: p.price });
const lp = (p: Pivot, label: string) => ({ ...pt(p), type: p.type, label });
const at = (bars: Bar[], index: number, price: number): PricePoint => ({ index, date: bars[index]!.date, price });

/** 在 (fromIdx, 結尾] 內第一個符合條件的 K 線索引,沒有回傳 null。 */
function firstAfter(bars: Bar[], fromIdx: number, test: (b: Bar, i: number) => boolean): number | null {
  for (let i = fromIdx + 1; i < bars.length; i++) if (test(bars[i]!, i)) return i;
  return null;
}

function priorExtreme(bars: Bar[], idx: number, kind: 'high' | 'low'): number {
  const from = Math.max(0, idx - CP.priorLookback);
  let v = kind === 'high' ? -Infinity : Infinity;
  for (let i = from; i <= idx; i++) v = kind === 'high' ? Math.max(v, bars[i]!.high) : Math.min(v, bars[i]!.low);
  return v;
}

function detectDouble(bars: Bar[], p: Pivot[], out: ChartPattern[]) {
  for (let k = 0; k + 2 < p.length; k++) {
    const a = p[k]!;
    const m = p[k + 1]!;
    const b = p[k + 2]!;
    const bottom = a.type === 'low' && m.type === 'high' && b.type === 'low';
    const top = a.type === 'high' && m.type === 'low' && b.type === 'high';
    if (!bottom && !top) continue;
    const spacing = b.index - a.index;
    if (spacing < CP.doubleMinSpacing || spacing > CP.doubleMaxSpacing) continue;
    if (Math.abs(b.price - a.price) / Math.min(a.price, b.price) > CP.doubleTolerance) continue;

    if (bottom) {
      const lowest = Math.min(a.price, b.price);
      if ((m.price - Math.max(a.price, b.price)) / Math.max(a.price, b.price) < CP.doubleMinDepth) continue;
      if (priorExtreme(bars, a.index, 'high') < a.price * (1 + CP.doubleMinDepth)) continue;
      const failed = firstAfter(bars, b.index, (x) => x.close < lowest * (1 - CP.doubleTolerance));
      const breakout = firstAfter(bars, b.index, (x) => x.close > m.price);
      if (failed !== null && (breakout === null || failed < breakout)) continue;
      out.push({
        key: 'double_bottom', name: NAMES.double_bottom, direction: '偏多', status: breakout === null ? '形成中' : '已突破',
        startIndex: a.index, endIndex: b.index, breakoutIndex: breakout,
        points: [lp(a, '底 1'), lp(m, '頸線高點'), lp(b, '底 2')],
        lines: [{ label: '頸線', from: pt(m), to: at(bars, bars.length - 1, m.price) }],
      });
    } else {
      const highest = Math.max(a.price, b.price);
      if ((Math.min(a.price, b.price) - m.price) / Math.min(a.price, b.price) < CP.doubleMinDepth) continue;
      if (priorExtreme(bars, a.index, 'low') > a.price * (1 - CP.doubleMinDepth)) continue;
      const failed = firstAfter(bars, b.index, (x) => x.close > highest * (1 + CP.doubleTolerance));
      const breakout = firstAfter(bars, b.index, (x) => x.close < m.price);
      if (failed !== null && (breakout === null || failed < breakout)) continue;
      out.push({
        key: 'double_top', name: NAMES.double_top, direction: '偏空', status: breakout === null ? '形成中' : '已突破',
        startIndex: a.index, endIndex: b.index, breakoutIndex: breakout,
        points: [lp(a, '頂 1'), lp(m, '頸線低點'), lp(b, '頂 2')],
        lines: [{ label: '頸線', from: pt(m), to: at(bars, bars.length - 1, m.price) }],
      });
    }
  }
}

function detectHeadShoulders(bars: Bar[], p: Pivot[], out: ChartPattern[]) {
  for (let k = 0; k + 4 < p.length; k++) {
    const [s1, t1, h, t2, s2] = [p[k]!, p[k + 1]!, p[k + 2]!, p[k + 3]!, p[k + 4]!];
    if (s2.index - s1.index < CP.hsMinSpan) continue;
    const top = s1.type === 'high' && t1.type === 'low' && h.type === 'high' && t2.type === 'low' && s2.type === 'high';
    const bottom = s1.type === 'low' && t1.type === 'high' && h.type === 'low' && t2.type === 'high' && s2.type === 'low';
    if (!top && !bottom) continue;
    if (Math.abs(t1.price - t2.price) / Math.min(t1.price, t2.price) > CP.neckTolerance) continue;
    if (Math.abs(s1.price - s2.price) / Math.min(s1.price, s2.price) > CP.shoulderTolerance) continue;
    const neck = { from: pt(t1), to: pt(t2) };
    const neckLine: PatternLine = { label: '頸線', from: neck.from, to: at(bars, bars.length - 1, lineAt(neck, bars.length - 1)) };

    if (top) {
      if (h.price < Math.max(s1.price, s2.price) * (1 + CP.headMargin)) continue;
      const failed = firstAfter(bars, s2.index, (x) => x.close > h.price);
      const breakout = firstAfter(bars, s2.index, (x, i) => x.close < lineAt(neck, i));
      if (failed !== null && (breakout === null || failed < breakout)) continue;
      out.push({
        key: 'hs_top', name: NAMES.hs_top, direction: '偏空', status: breakout === null ? '形成中' : '已突破',
        startIndex: s1.index, endIndex: s2.index, breakoutIndex: breakout,
        points: [lp(s1, '左肩'), lp(t1, '頸線點 1'), lp(h, '頭'), lp(t2, '頸線點 2'), lp(s2, '右肩')],
        lines: [neckLine],
      });
    } else {
      if (h.price > Math.min(s1.price, s2.price) * (1 - CP.headMargin)) continue;
      const failed = firstAfter(bars, s2.index, (x) => x.close < h.price);
      const breakout = firstAfter(bars, s2.index, (x, i) => x.close > lineAt(neck, i));
      if (failed !== null && (breakout === null || failed < breakout)) continue;
      out.push({
        key: 'hs_bottom', name: NAMES.hs_bottom, direction: '偏多', status: breakout === null ? '形成中' : '已突破',
        startIndex: s1.index, endIndex: s2.index, breakoutIndex: breakout,
        points: [lp(s1, '左肩'), lp(t1, '頸線點 1'), lp(h, '頭'), lp(t2, '頸線點 2'), lp(s2, '右肩')],
        lines: [neckLine],
      });
    }
  }
}

function detectTriangle(bars: Bar[], p: Pivot[], out: ChartPattern[]) {
  if (p.length < 4) return;
  const last4 = p.slice(-4);
  const alternating = last4.every((x, i) => i === 0 || x.type !== last4[i - 1]!.type);
  if (!alternating) return;
  const first = last4[0]!;
  const last = last4[3]!;
  const span = last.index - first.index;
  if (span < CP.triMinSpan || bars.length - 1 - last.index > CP.triMaxAge) return;

  const highs = last4.filter((x) => x.type === 'high');
  const lows = last4.filter((x) => x.type === 'low');
  const [h1, h2] = [highs[0]!, highs[1]!];
  const [l1, l2] = [lows[0]!, lows[1]!];
  const highsFlat = Math.abs(h2.price - h1.price) / h1.price <= CP.flatTolerance;
  const lowsFlat = Math.abs(l2.price - l1.price) / l1.price <= CP.flatTolerance;
  const highsFall = h2.price < h1.price * (1 - CP.slopeMinChange);
  const lowsRise = l2.price > l1.price * (1 + CP.slopeMinChange);

  let key: ChartPatternKey | null = null;
  if (highsFall && lowsRise) key = 'tri_sym';
  else if (highsFlat && lowsRise) key = 'tri_asc';
  else if (lowsFlat && highsFall) key = 'tri_desc';
  if (!key) return;

  const upper = { from: pt(h1), to: pt(h2) };
  const lower = { from: pt(l1), to: pt(l2) };
  // 兩條邊線的交點(頂點)必須在最後一個轉折之後、3 倍跨度之內,才算收斂
  const su = (h2.price - h1.price) / (h2.index - h1.index);
  const sl = (l2.price - l1.price) / (l2.index - l1.index);
  if (su === sl) return;
  const apex = (l1.price - h1.price + su * h1.index - sl * l1.index) / (su - sl);
  if (!(apex > last.index && apex <= last.index + CP.triApexFactor * span)) return;

  let breakout: number | null = null;
  let dir: 'up' | 'down' | null = null;
  for (let i = last.index + 1; i < bars.length; i++) {
    const c = bars[i]!.close;
    if (c > lineAt(upper, i)) {
      breakout = i;
      dir = 'up';
      break;
    }
    if (c < lineAt(lower, i)) {
      breakout = i;
      dir = 'down';
      break;
    }
  }
  const lastIdx = bars.length - 1;
  const direction: Direction = dir === 'up' ? '偏多' : dir === 'down' ? '偏空' : key === 'tri_asc' ? '偏多' : key === 'tri_desc' ? '偏空' : '中性';
  out.push({
    key, name: NAMES[key], direction, status: breakout === null ? '形成中' : '已突破',
    startIndex: first.index, endIndex: last.index, breakoutIndex: breakout,
    // 例如「高點 1」「低點 2」:同類型的第幾個
    points: last4.map((x, i) => lp(x, `${x.type === 'high' ? '高點' : '低點'} ${last4.slice(0, i + 1).filter((y) => y.type === x.type).length}`)),
    lines: [
      { label: '上緣', from: upper.from, to: at(bars, lastIdx, lineAt(upper, lastIdx)) },
      { label: '下緣', from: lower.from, to: at(bars, lastIdx, lineAt(lower, lastIdx)) },
    ],
  });
}

/** 辨識近期的價格形態,由新到舊(依關鍵轉折的結束位置)。只使用已確認的轉折點。 */
export function detectChartPatterns(bars: Bar[], threshold: number = CP.zigzagThreshold): ChartPattern[] {
  const pivots = zigzag(bars, threshold).filter((x) => x.confirmed);
  const out: ChartPattern[] = [];
  detectDouble(bars, pivots, out);
  detectHeadShoulders(bars, pivots, out);
  detectTriangle(bars, pivots, out);
  return out.filter((x) => bars.length - 1 - x.endIndex <= CP.maxAge).sort((a, b) => b.endIndex - a.endIndex);
}

