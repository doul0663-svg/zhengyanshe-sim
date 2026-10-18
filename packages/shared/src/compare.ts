/**
 * 個股與大盤(發行量加權股價指數)比較:資料解析與純計算。
 * 比較只呈現「個股相對大盤的強弱」這個事實,不判斷好壞,也不是進出場訊號。
 */

export interface IndexBar {
  /** YYYY-MM-DD */
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
}

const num = (v: unknown): number | null => {
  const n = Number(String(v ?? '').replace(/,/g, '').trim());
  return Number.isFinite(n) && String(v ?? '').trim() !== '' ? n : null;
};

/** '115/10/01' -> '2026-10-01' */
function rocSlashToIso(s: string): string | null {
  const m = /^(\d{2,3})\/(\d{2})\/(\d{2})$/.exec(s.trim());
  return m ? `${Number(m[1]) + 1911}-${m[2]}-${m[3]}` : null;
}

/** 證交所 MI_5MINS_HIST(發行量加權股價指數歷史資料,單月)→ 每日開高低收。stat 非 OK 回傳空陣列。 */
export function parseIndexHist(json: unknown): IndexBar[] {
  const j = json as { stat?: string; data?: unknown[][] };
  if (j?.stat !== 'OK' || !Array.isArray(j.data)) return [];
  const out: IndexBar[] = [];
  for (const r of j.data) {
    const date = rocSlashToIso(String(r[0] ?? ''));
    const open = num(r[1]);
    const high = num(r[2]);
    const low = num(r[3]);
    const close = num(r[4]);
    if (date && open !== null && high !== null && low !== null && close !== null) out.push({ date, open, high, low, close });
  }
  return out;
}

/** 依個股的日期順序,把大盤收盤價對齊上去;大盤沒有該日資料就是 null。 */
export function alignIndexClose(stockDates: string[], index: { date: string; close: number }[]): (number | null)[] {
  const by = new Map(index.map((r) => [r.date, r.close]));
  return stockDates.map((d) => by.get(d) ?? null);
}

/**
 * 相對強弱線:個股收盤 ÷ 大盤收盤,並把「兩者都有資料的第一天」換算成 100。
 * 線往上代表個股相對大盤變強、往下代表變弱(只是比值,不是買賣訊號)。任一邊缺值的日子為 null。
 */
export function relativeLine(stock: (number | null)[], index: (number | null)[]): (number | null)[] {
  let base: number | null = null;
  return stock.map((s, i) => {
    const x = index[i] ?? null;
    if (s === null || x === null || s <= 0 || x <= 0) return null;
    const ratio = s / x;
    base ??= ratio;
    return (ratio / base) * 100;
  });
}

export interface PeriodCompare {
  /** 期間(交易日數) */
  days: number;
  stockPct: number;
  indexPct: number;
  /** 個股報酬 − 大盤報酬(百分點) */
  diff: number;
}

/** 最近 n 個交易日的個股與大盤漲跌幅比較(以 n 天前收盤為基準)。資料不足或缺值回傳 null。 */
export function periodCompare(stock: (number | null)[], index: (number | null)[], days: number): PeriodCompare | null {
  const last = stock.length - 1;
  const from = last - days;
  if (days <= 0 || from < 0) return null;
  const s0 = stock[from];
  const s1 = stock[last];
  const i0 = index[from];
  const i1 = index[last];
  if (s0 == null || s1 == null || i0 == null || i1 == null || s0 <= 0 || i0 <= 0) return null;
  const stockPct = (s1 / s0 - 1) * 100;
  const indexPct = (i1 / i0 - 1) * 100;
  return { days, stockPct, indexPct, diff: stockPct - indexPct };
}

export const COMPARE_NOTE =
  '相對大盤只是把個股與加權指數放在一起比較,看它最近比大盤強或弱;不代表個股接下來會繼續強或弱,也不是進出場訊號。大盤指數不含股息,個股價格也未還原權息。';
