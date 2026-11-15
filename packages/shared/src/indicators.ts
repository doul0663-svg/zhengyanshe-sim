/**
 * 技術指標(日 K)。全部由程式計算,AI 只負責解讀,不自行計算。
 *
 * 計算慣例:
 * - EMA 以第一筆收盤價作為起始值(多數看盤軟體做法);資料夠長時起始值影響會收斂。
 * - 布林通道的標準差使用母體標準差(除以 N)。
 * - RSI 使用 Wilder 平滑法,第一筆平均值為前 14 個漲跌幅的簡單平均。
 * - KD 為台灣算法:K、D 初值 50,RSV 由第 9 根開始計算。
 */

export interface Bar {
  /** YYYY-MM-DD */
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  /** 成交量(張) */
  volume: number;
}

export interface IndicatorRow {
  ma5: number | null;
  ma10: number | null;
  ma20: number | null;
  ma60: number | null;
  dif: number | null;
  dea: number | null;
  macdHist: number | null;
  k: number | null;
  d: number | null;
  bbUpper: number | null;
  bbMid: number | null;
  bbLower: number | null;
  rsi14: number | null;
  volMa5: number | null;
  volMa20: number | null;
}

type Series = (number | null)[];

/** 簡單移動平均;前 n−1 筆為 null。 */
export function sma(values: number[], n: number): Series {
  const out: Series = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i]!;
    if (i >= n) sum -= values[i - n]!;
    if (i >= n - 1) out[i] = sum / n;
  }
  return out;
}

/** 指數移動平均,以第一筆值為起始。 */
export function ema(values: number[], n: number): number[] {
  const a = 2 / (n + 1);
  const out: number[] = [];
  for (let i = 0; i < values.length; i++) {
    out.push(i === 0 ? values[0]! : out[i - 1]! + a * (values[i]! - out[i - 1]!));
  }
  return out;
}

export function macd(closes: number[], fast = 12, slow = 26, signal = 9) {
  const n = closes.length;
  const dif: Series = new Array(n).fill(null);
  const dea: Series = new Array(n).fill(null);
  const hist: Series = new Array(n).fill(null);
  if (n < slow) return { dif, dea, hist };

  const ef = ema(closes, fast);
  const es = ema(closes, slow);
  const difAll = closes.map((_, i) => ef[i]! - es[i]!);
  for (let i = slow - 1; i < n; i++) dif[i] = difAll[i]!;

  const deaPart = ema(difAll.slice(slow - 1), signal);
  for (let i = slow - 1; i < n; i++) {
    const j = i - (slow - 1);
    // DEA 要累積滿 signal 筆才算有效
    if (j >= signal - 1) {
      dea[i] = deaPart[j]!;
      hist[i] = difAll[i]! - deaPart[j]!;
    }
  }
  return { dif, dea, hist };
}

/** 台灣算法 KD(9, 3, 3)。 */
export function kd(bars: Bar[], period = 9) {
  const n = bars.length;
  const k: Series = new Array(n).fill(null);
  const d: Series = new Array(n).fill(null);
  let prevK = 50;
  let prevD = 50;
  for (let i = period - 1; i < n; i++) {
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = i - period + 1; j <= i; j++) {
      hi = Math.max(hi, bars[j]!.high);
      lo = Math.min(lo, bars[j]!.low);
    }
    // 九日內最高 = 最低(完全沒有波動)時 RSV 無法計算,視為中性 50
    const rsv = hi === lo ? 50 : ((bars[i]!.close - lo) / (hi - lo)) * 100;
    prevK = (2 / 3) * prevK + (1 / 3) * rsv;
    prevD = (2 / 3) * prevD + (1 / 3) * prevK;
    k[i] = prevK;
    d[i] = prevD;
  }
  return { k, d };
}

export function bollinger(closes: number[], n = 20, mult = 2) {
  const mid = sma(closes, n);
  const upper: Series = new Array(closes.length).fill(null);
  const lower: Series = new Array(closes.length).fill(null);
  for (let i = n - 1; i < closes.length; i++) {
    const m = mid[i]!;
    let sq = 0;
    for (let j = i - n + 1; j <= i; j++) sq += (closes[j]! - m) ** 2;
    const sd = Math.sqrt(sq / n);
    upper[i] = m + mult * sd;
    lower[i] = m - mult * sd;
  }
  return { mid, upper, lower };
}

/** Wilder RSI。 */
export function rsi(closes: number[], n = 14): Series {
  const out: Series = new Array(closes.length).fill(null);
  if (closes.length <= n) return out;
  let avgGain = 0;
  let avgLoss = 0;
  for (let i = 1; i <= n; i++) {
    const diff = closes[i]! - closes[i - 1]!;
    if (diff >= 0) avgGain += diff;
    else avgLoss -= diff;
  }
  avgGain /= n;
  avgLoss /= n;
  const calc = () => (avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss));
  out[n] = calc();
  for (let i = n + 1; i < closes.length; i++) {
    const diff = closes[i]! - closes[i - 1]!;
    avgGain = (avgGain * (n - 1) + Math.max(diff, 0)) / n;
    avgLoss = (avgLoss * (n - 1) + Math.max(-diff, 0)) / n;
    out[i] = calc();
  }
  return out;
}

/** 一次算完所有指標,陣列長度與 bars 相同。 */
export function computeIndicators(bars: Bar[]): IndicatorRow[] {
  const closes = bars.map((b) => b.close);
  const vols = bars.map((b) => b.volume);
  const ma5 = sma(closes, 5);
  const ma10 = sma(closes, 10);
  const ma20 = sma(closes, 20);
  const ma60 = sma(closes, 60);
  const m = macd(closes);
  const kdv = kd(bars);
  const bb = bollinger(closes);
  const r = rsi(closes);
  const v5 = sma(vols, 5);
  const v20 = sma(vols, 20);

  return bars.map((_, i) => ({
    ma5: ma5[i]!,
    ma10: ma10[i]!,
    ma20: ma20[i]!,
    ma60: ma60[i]!,
    dif: m.dif[i]!,
    dea: m.dea[i]!,
    macdHist: m.hist[i]!,
    k: kdv.k[i]!,
    d: kdv.d[i]!,
    bbUpper: bb.upper[i]!,
    bbMid: bb.mid[i]!,
    bbLower: bb.lower[i]!,
    rsi14: r[i]!,
    volMa5: v5[i]!,
    volMa20: v20[i]!,
  }));
}

/** KD 鈍化:K 值連續幾日停在 80 以上(或 20 以下)才算。3 日是台灣常見的說法,沒有公定標準。 */
export const KD_BLUNT_DAYS = 3;

export interface KdBlunt {
  /** 達到門檻才有值;否則為 null */
  state: '高檔鈍化' | '低檔鈍化' | null;
  /** 最後一筆往回數,K 值連續在 80 以上(或 20 以下)的天數(含最後一筆) */
  days: number;
}

export function kdBlunt(ks: (number | null)[], minDays = KD_BLUNT_DAYS): KdBlunt {
  const last = ks[ks.length - 1];
  if (last === null || last === undefined) return { state: null, days: 0 };
  const high = last > 80;
  const low = last < 20;
  if (!high && !low) return { state: null, days: 0 };
  let days = 0;
  for (let i = ks.length - 1; i >= 0; i--) {
    const k = ks[i];
    if (k === null || k === undefined) break;
    if (high ? k > 80 : k < 20) days++;
    else break;
  }
  return { state: days >= minDays ? (high ? '高檔鈍化' : '低檔鈍化') : null, days };
}

export interface KdBluntRun {
  state: '高檔鈍化' | '低檔鈍化';
  /** 這一段在序列裡的起訖位置(含頭含尾) */
  from: number;
  to: number;
  /** 連續天數 */
  days: number;
}

/**
 * 找出整段歷史裡每一次 KD 鈍化:K 值連續 minDays 日以上「嚴格大於 80」或「嚴格小於 20」。
 * 缺值(null)會中斷連續;剛好等於 80 或 20 不算。畫圖時段內每一天都標。
 */
export function kdBluntRuns(ks: (number | null)[], minDays = KD_BLUNT_DAYS): KdBluntRun[] {
  const runs: KdBluntRun[] = [];
  let start = -1;
  let kind: 'high' | 'low' | null = null;
  const flush = (end: number) => {
    if (kind && start >= 0 && end - start + 1 >= minDays) runs.push({ state: kind === 'high' ? '高檔鈍化' : '低檔鈍化', from: start, to: end, days: end - start + 1 });
    start = -1;
    kind = null;
  };
  for (let i = 0; i < ks.length; i++) {
    const k = ks[i];
    const now: 'high' | 'low' | null = k === null || k === undefined ? null : k > 80 ? 'high' : k < 20 ? 'low' : null;
    if (now !== kind) {
      flush(i - 1);
      if (now) {
        kind = now;
        start = i;
      }
    }
  }
  flush(ks.length - 1);
  return runs;
}
