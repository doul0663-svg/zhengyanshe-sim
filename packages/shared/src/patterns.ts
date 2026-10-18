import { sma, type Bar } from './indicators';
import { PATTERN_TEXTS } from './pattern-texts';
import type { Direction, Signal, Strength } from './signals';

/**
 * K 線型態。判斷標準採「TA-Lib 的尺度 + 趨勢條件」的混合版:
 *
 * 一、尺度與形狀條件參考開源技術分析函式庫 TA-Lib(src/ta_func/ta_CDL*.c 與 ta_global.c 的預設值):
 *   「長」「短」「十字」不用固定百分比,而是相對於「前 N 根 K 線的平均」,不同波動的股票會自動調整。
 *     BodyLong      實體 > 前 10 根平均實體 × 1.0
 *     BodyVeryLong  實體 > 前 10 根平均實體 × 3.0
 *     BodyShort     實體 < 前 10 根平均實體 × 1.0
 *     BodyDoji      實體 ≤ 前 10 根平均全距 × 0.1
 *     ShadowLong    影線 > 該根 K 線自己的實體 × 1.0
 *     ShadowShort   影線 < 前 10 根平均影線 × 1.0(影線平均 = (上影 + 下影) / 2)
 *     ShadowVeryShort 影線 < 前 10 根平均全距 × 0.1
 *   晨星/夜星的「第三根回升/回落幅度」採 TA-Lib 預設 penetration = 0.3。
 *   吞噬的包覆條件逐字採 TA-Lib CDLENGULFING 的比較方式(一端可相等,不可兩端都相等)。
 *
 * 二、趨勢條件是本專案加的(TA-Lib 的型態函式完全不看趨勢):
 *   TA-Lib 的錘子線用「實體靠近前一根低點」、上吊線用「實體靠近前一根高點」來暗示位置;
 *   本專案改用明確的趨勢,才能像教科書一樣區分「錘子線 / 上吊線」「倒錘線 / 流星線」。
 *   趨勢以「型態出現的前一天」為準:
 *     上漲:近 5 日報酬 > +3% 且收盤 > MA20;下跌:近 5 日報酬 < −3% 且收盤 < MA20;其餘為盤整。
 *   吞噬不強制要求趨勢,但出現在對應趨勢之後時強度較高。
 *
 * 三、與 TA-Lib 的差異:
 *   - 倒錘線/流星線:TA-Lib 要求實體整體跳空於前一根實體之外,本專案同樣要求,再加趨勢。
 *   - 長紅/長黑:TA-Lib 的 CDLLONGLINE 不分顏色,本專案依收盤高低分成長紅與長黑。
 *   - 不再使用規格書原本的固定「漲跌幅 ≥ 3%」「實體 ≥ 70% 全距」「下影線 ≥ 2 倍實體」。
 *
 * 沒有任何一組定義是公定標準;TA-Lib 只是業界最常被引用的實作之一。
 */

export type Trend = '上漲' | '下跌' | '盤整';

const body = (b: Bar) => Math.abs(b.close - b.open);
const range = (b: Bar) => b.high - b.low;
const upper = (b: Bar) => b.high - Math.max(b.open, b.close);
const lower = (b: Bar) => Math.min(b.open, b.close) - b.low;

type RangeKind = 'body' | 'highLow' | 'shadows';
interface CandleSetting {
  kind: RangeKind;
  /** 平均的根數;0 代表只看該根 K 線自己 */
  period: number;
  factor: number;
}

/** TA-Lib 的預設 candle settings(ta_global.c) */
export const CANDLE_SETTINGS = {
  bodyLong: { kind: 'body', period: 10, factor: 1.0 },
  bodyVeryLong: { kind: 'body', period: 10, factor: 3.0 },
  bodyShort: { kind: 'body', period: 10, factor: 1.0 },
  bodyDoji: { kind: 'highLow', period: 10, factor: 0.1 },
  shadowLong: { kind: 'body', period: 0, factor: 1.0 },
  shadowShort: { kind: 'shadows', period: 10, factor: 1.0 },
  shadowVeryShort: { kind: 'highLow', period: 10, factor: 0.1 },
} as const satisfies Record<string, CandleSetting>;

/** 晨星/夜星第三根深入第一根實體的比例(TA-Lib 預設) */
export const STAR_PENETRATION = 0.3;

const rangeOf = (b: Bar, kind: RangeKind) => (kind === 'body' ? body(b) : kind === 'highLow' ? range(b) : upper(b) + lower(b));

/** TA_CANDLEAVERAGE:不含當根,取前 period 根的平均再乘 factor;資料不足回傳 null。 */
function avg(bars: Bar[], idx: number, s: CandleSetting): number | null {
  const div = s.kind === 'shadows' ? 2 : 1;
  if (s.period === 0) return (s.factor * rangeOf(bars[idx]!, s.kind)) / div;
  if (idx - s.period < 0) return null;
  let sum = 0;
  for (let j = idx - s.period; j < idx; j++) sum += rangeOf(bars[j]!, s.kind);
  return (s.factor * (sum / s.period)) / div;
}

/** 前一日為基準的趨勢。 */
export function trendBefore(bars: Bar[], ma20: (number | null)[], i: number): Trend {
  const j = i - 1;
  if (j < 5) return '盤整';
  const m = ma20[j];
  if (m === null || m === undefined) return '盤整';
  const ret = bars[j]!.close / bars[j - 5]!.close - 1;
  if (ret > 0.03 && bars[j]!.close > m) return '上漲';
  if (ret < -0.03 && bars[j]!.close < m) return '下跌';
  return '盤整';
}

const lt = (a: number, b: number | null) => b !== null && a < b;
const gt = (a: number, b: number | null) => b !== null && a > b;

/** 小實體 + 長下影 + 極短上影(TA-Lib CDLHAMMER / CDLHANGINGMAN 的形狀部分) */
function isHammerShape(bars: Bar[], i: number): boolean {
  const b = bars[i]!;
  return (
    lt(body(b), avg(bars, i, CANDLE_SETTINGS.bodyShort)) &&
    gt(lower(b), avg(bars, i, CANDLE_SETTINGS.shadowLong)) &&
    lt(upper(b), avg(bars, i, CANDLE_SETTINGS.shadowVeryShort))
  );
}

/** 小實體 + 長上影 + 極短下影(TA-Lib CDLINVERTEDHAMMER / CDLSHOOTINGSTAR 的形狀部分) */
function isInvertedShape(bars: Bar[], i: number): boolean {
  const b = bars[i]!;
  return (
    lt(body(b), avg(bars, i, CANDLE_SETTINGS.bodyShort)) &&
    gt(upper(b), avg(bars, i, CANDLE_SETTINGS.shadowLong)) &&
    lt(lower(b), avg(bars, i, CANDLE_SETTINGS.shadowVeryShort))
  );
}

const bodyTop = (b: Bar) => Math.max(b.open, b.close);
const bodyBottom = (b: Bar) => Math.min(b.open, b.close);

function make(key: string, direction: Direction, strength: number): Signal {
  const t = PATTERN_TEXTS[key]!;
  return {
    key,
    category: '型態',
    name: t.name,
    direction,
    strength: Math.max(1, Math.min(3, strength)) as Strength,
    explanation: t.explanation,
    limitation: t.limitation,
    basis: t.basis,
  };
}

/** 第 i 根 K 線當日出現的型態(含以它為最後一根的多根型態)。 */
export function detectPatternsAt(bars: Bar[], i: number, ma20 = sma(bars.map((b) => b.close), 20)): Signal[] {
  const out: Signal[] = [];
  const b = bars[i];
  if (!b || i < 1) return out;
  const prev = bars[i - 1]!;
  const trend = trendBefore(bars, ma20, i);

  // 錘子線 / 上吊線(同形狀,以趨勢區分)
  if (isHammerShape(bars, i)) {
    if (trend === '下跌') out.push(make('hammer', '偏多', 2));
    if (trend === '上漲') out.push(make('hanging_man', '偏空', 2));
  }

  // 倒錘線 / 流星線(同形狀 + 跳空 + 趨勢)
  if (isInvertedShape(bars, i)) {
    if (trend === '下跌' && bodyTop(b) < bodyBottom(prev)) out.push(make('inverted_hammer', '偏多', 2));
    if (trend === '上漲' && bodyBottom(b) > bodyTop(prev)) out.push(make('shooting_star', '偏空', 2));
  }

  // 十字線:實體 ≤ 前 10 根平均全距的 10%;在趨勢中意義較大
  const dojiLimit = avg(bars, i, CANDLE_SETTINGS.bodyDoji);
  if (range(b) > 0 && dojiLimit !== null && body(b) <= dojiLimit) out.push(make('doji', '中性', trend === '盤整' ? 1 : 2));

  // 長紅 / 長黑(TA-Lib CDLLONGLINE:長實體 + 短影線,依顏色區分)
  const shadowShort = avg(bars, i, CANDLE_SETTINGS.shadowShort);
  if (gt(body(b), avg(bars, i, CANDLE_SETTINGS.bodyLong)) && lt(upper(b), shadowShort) && lt(lower(b), shadowShort)) {
    const veryLong = gt(body(b), avg(bars, i, CANDLE_SETTINGS.bodyVeryLong));
    if (b.close > b.open) out.push(make('long_red', '偏多', veryLong ? 3 : 2));
    if (b.close < b.open) out.push(make('long_black', '偏空', veryLong ? 3 : 2));
  }

  // 吞噬(逐字採 TA-Lib CDLENGULFING 的比較)
  if (
    b.close >= b.open &&
    prev.close < prev.open &&
    ((b.close >= prev.open && b.open < prev.close) || (b.close > prev.open && b.open <= prev.close))
  ) {
    out.push(make('bull_engulf', '偏多', trend === '下跌' ? 3 : 2));
  }
  if (
    b.close < b.open &&
    prev.close >= prev.open &&
    ((b.open >= prev.close && b.close < prev.open) || (b.open > prev.close && b.close <= prev.open))
  ) {
    out.push(make('bear_engulf', '偏空', trend === '上漲' ? 3 : 2));
  }

  // 晨星 / 夜星(三根;TA-Lib CDLMORNINGSTAR / CDLEVENINGSTAR)
  if (i >= 2) {
    const b1 = bars[i - 2]!;
    const b2 = prev;
    const first = body(b1);
    const longFirst = gt(first, avg(bars, i - 2, CANDLE_SETTINGS.bodyLong));
    const smallStar = body(b2) <= (avg(bars, i - 1, CANDLE_SETTINGS.bodyShort) ?? -1);
    const thirdBig = gt(body(b), avg(bars, i, CANDLE_SETTINGS.bodyShort));

    if (b1.close < b1.open && longFirst && smallStar && bodyTop(b2) < bodyBottom(b1) && b.close >= b.open && thirdBig && b.close > b1.close + first * STAR_PENETRATION) {
      out.push(make('morning_star', '偏多', 3));
    }
    if (b1.close >= b1.open && longFirst && smallStar && bodyBottom(b2) > bodyTop(b1) && b.close < b.open && thirdBig && b.close < b1.close - first * STAR_PENETRATION) {
      out.push(make('evening_star', '偏空', 3));
    }
  }

  return out;
}

export interface PatternHit {
  date: string;
  index: number;
  signals: Signal[];
}

/** 近 lastN 根 K 線中出現的型態,由新到舊。 */
export function detectPatterns(bars: Bar[], lastN = 60): PatternHit[] {
  const ma20 = sma(bars.map((b) => b.close), 20);
  const hits: PatternHit[] = [];
  for (let i = bars.length - 1; i >= Math.max(1, bars.length - lastN); i--) {
    const signals = detectPatternsAt(bars, i, ma20);
    if (signals.length > 0) hits.push({ date: bars[i]!.date, index: i, signals });
  }
  return hits;
}

/** 最新一根 K 線的型態訊號(寫入 signals_daily 用)。 */
export const latestPatternSignals = (bars: Bar[]) => detectPatternsAt(bars, bars.length - 1);
