import { kdBlunt, type Bar, type IndicatorRow } from './indicators';
import { fillText, TECH_SIGNAL_TEXTS } from './signal-texts';

export type Direction = '偏多' | '偏空' | '中性';
export type Strength = 1 | 2 | 3;

export interface Signal {
  /** 規則代號,例 ma_up_20;用於對應文案與去重 */
  key: string;
  category: '技術面' | '型態' | '籌碼面' | '基本面';
  name: string;
  direction: Direction;
  strength: Strength;
  explanation: string;
  limitation: string;
  /** 判斷依據(參考的演算法/來源),可選 */
  basis?: string;
}

const clamp = (n: number): Strength => Math.max(1, Math.min(3, n)) as Strength;

function make(
  textKey: string,
  direction: Direction,
  strength: number,
  opts: { n?: number; keySuffix?: string } = {},
): Signal {
  const t = TECH_SIGNAL_TEXTS[textKey]!;
  return {
    key: opts.keySuffix ? `${textKey}_${opts.keySuffix}` : textKey,
    category: '技術面',
    name: fillText(t.name, opts.n),
    direction,
    strength: clamp(strength),
    explanation: fillText(t.explanation, opts.n),
    limitation: fillText(t.limitation, opts.n),
  };
}

const MA_STRENGTH: Record<number, number> = { 5: 1, 10: 1, 20: 2, 60: 3 };

/** 帶寬 (上軌 − 下軌) / 中軌 */
const bandwidth = (r: IndicatorRow) =>
  r.bbUpper !== null && r.bbLower !== null && r.bbMid ? (r.bbUpper - r.bbLower) / r.bbMid : null;

/**
 * 計算第 i 根 K 線當日的技術訊號。
 * - 均線穿越:前一日收盤與前一日均線比較,今日收盤與今日均線比較。
 * - 量增:以「前 5 個交易日的平均量」為基準(不含當日),避免當日爆量拉高均量而稀釋訊號。
 */
export function technicalSignalsAt(bars: Bar[], ind: IndicatorRow[], i: number): Signal[] {
  const out: Signal[] = [];
  const cur = ind[i];
  const bar = bars[i];
  if (!cur || !bar || i < 1) return out;
  const prev = ind[i - 1]!;
  const prevBar = bars[i - 1]!;

  // 站上 / 跌破均線
  for (const n of [5, 10, 20, 60] as const) {
    const key = `ma${n}` as const;
    const m = cur[key];
    const pm = prev[key];
    if (m === null || pm === null) continue;
    if (prevBar.close < pm && bar.close > m) out.push(make('ma_up', '偏多', MA_STRENGTH[n]!, { n, keySuffix: String(n) }));
    if (prevBar.close > pm && bar.close < m) out.push(make('ma_down', '偏空', MA_STRENGTH[n]!, { n, keySuffix: String(n) }));
  }

  // 均線排列
  if (cur.ma5 !== null && cur.ma10 !== null && cur.ma20 !== null && cur.ma60 !== null) {
    if (cur.ma5 > cur.ma10 && cur.ma10 > cur.ma20 && cur.ma20 > cur.ma60) out.push(make('ma_bull_align', '偏多', 2));
    if (cur.ma5 < cur.ma10 && cur.ma10 < cur.ma20 && cur.ma20 < cur.ma60) out.push(make('ma_bear_align', '偏空', 2));
  }

  // MACD
  if (cur.dif !== null && cur.dea !== null && prev.dif !== null && prev.dea !== null) {
    if (prev.dif <= prev.dea && cur.dif > cur.dea) out.push(make('macd_golden', '偏多', 2 + (cur.dif > 0 ? 1 : 0)));
    if (prev.dif >= prev.dea && cur.dif < cur.dea) out.push(make('macd_death', '偏空', 2));
  }
  if (cur.macdHist !== null && prev.macdHist !== null) {
    if (prev.macdHist <= 0 && cur.macdHist > 0) out.push(make('macd_hist_pos', '偏多', 1));
    if (prev.macdHist >= 0 && cur.macdHist < 0) out.push(make('macd_hist_neg', '偏空', 1));
  }

  // KD
  if (cur.k !== null && cur.d !== null && prev.k !== null && prev.d !== null) {
    if (prev.k <= prev.d && cur.k > cur.d) out.push(make('kd_golden', '偏多', 2 + (cur.k < 20 ? 1 : 0)));
    if (prev.k >= prev.d && cur.k < cur.d) out.push(make('kd_death', '偏空', 2 + (cur.k > 80 ? 1 : 0)));
  }
  if (cur.k !== null) {
    // K 值連續 3 日以上停在極端區 = 鈍化(此時超買/超賣訊號失效,以鈍化取代,不重複顯示)
    const blunt = kdBlunt(ind.slice(Math.max(0, i - 59), i + 1).map((r) => r.k));
    if (blunt.state === '高檔鈍化') out.push(make('kd_blunt_high', '中性', 2, { n: blunt.days }));
    else if (cur.k > 80) out.push(make('kd_overbought', '中性', 1));
    if (blunt.state === '低檔鈍化') out.push(make('kd_blunt_low', '中性', 2, { n: blunt.days }));
    else if (cur.k < 20) out.push(make('kd_oversold', '中性', 1));
  }

  // 布林通道
  if (cur.bbUpper !== null && cur.bbLower !== null) {
    if (bar.close > cur.bbUpper) out.push(make('bb_break_up', '偏多', 2));
    if (bar.close < cur.bbLower) out.push(make('bb_break_down', '偏空', 2));
  }
  const bwNow = bandwidth(cur);
  if (bwNow !== null && i >= 119) {
    const window = ind
      .slice(i - 119, i + 1)
      .map(bandwidth)
      .filter((v): v is number => v !== null);
    if (window.length >= 120) {
      const sorted = [...window].sort((a, b) => a - b);
      const p10 = sorted[Math.floor(0.1 * (sorted.length - 1))]!;
      if (bwNow <= p10) out.push(make('bb_squeeze', '中性', 1));
    }
  }

  // RSI
  if (cur.rsi14 !== null) {
    if (cur.rsi14 > 70) out.push(make('rsi_overbought', '中性', 1));
    if (cur.rsi14 < 30) out.push(make('rsi_oversold', '中性', 1));
  }

  // 量價
  if (prev.volMa5 !== null && bar.volume > 1.5 * prev.volMa5) {
    if (bar.close > bar.open) out.push(make('vol_up_price_up', '偏多', 2));
    if (bar.close < bar.open) out.push(make('vol_up_price_down', '偏空', 2));
  }

  return out;
}

/** 最新一根 K 線的技術訊號。 */
export const technicalSignals = (bars: Bar[], ind: IndicatorRow[]) => technicalSignalsAt(bars, ind, bars.length - 1);
