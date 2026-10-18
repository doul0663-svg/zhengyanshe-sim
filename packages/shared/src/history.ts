/**
 * 日 K 資料解析(證交所 / 櫃買中心)。格式經 2026-10-18 實測確認:
 * - 日期為民國年:個股月歷史 "115/09/01"、全部個股日資料 "1151016"
 * - 數字含千分位逗號;無成交時價格可能是 "--" 或空字串
 * - 證交所成交量單位為「股」,櫃買個股歷史為「張」,櫃買全部個股日資料為「股」
 * - 本專案一律以「張」儲存成交量
 */
import type { Bar } from './indicators';

/** "2,395.00" → 2395;"--"、空字串、非數字 → null */
export function parseNum(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const s = v.replaceAll(',', '').trim();
  if (s === '' || s === '--' || s === '-') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** "115/09/01" → "2026-09-01" */
export function parseRocDate(s: string): string | null {
  const m = /^(\d{2,3})\/(\d{2})\/(\d{2})$/.exec(s.trim());
  return m ? `${Number(m[1]) + 1911}-${m[2]}-${m[3]}` : null;
}

/** "1151016" → "2026-10-16" */
export function parseRocCompact(s: string): string | null {
  const m = /^(\d{2,3})(\d{2})(\d{2})$/.exec(s.trim());
  return m ? `${Number(m[1]) + 1911}-${m[2]}-${m[3]}` : null;
}

const sharesToLots = (shares: number) => Math.round(shares / 1000);

function toBar(date: string | null, o: unknown, h: unknown, l: unknown, c: unknown, volLots: number | null): Bar | null {
  const open = parseNum(o);
  const high = parseNum(h);
  const low = parseNum(l);
  const close = parseNum(c);
  if (!date || open === null || high === null || low === null || close === null || volLots === null) return null;
  return { date, open, high, low, close, volume: volLots };
}

/** 證交所 STOCK_DAY:欄位順序 日期、成交股數、成交金額、開、高、低、收、漲跌、筆數、註記 */
export function parseTwseStockDay(json: unknown): Bar[] {
  const j = json as { stat?: string; data?: string[][] };
  if (j?.stat !== 'OK' || !Array.isArray(j.data)) return [];
  const out: Bar[] = [];
  for (const r of j.data) {
    const shares = parseNum(r[1]);
    const bar = toBar(parseRocDate(r[0] ?? ''), r[3], r[4], r[5], r[6], shares === null ? null : sharesToLots(shares));
    if (bar) out.push(bar);
  }
  return out;
}

/** 櫃買 tradingStock:欄位順序 日期、成交張數、成交仟元、開、高、低、收、漲跌、筆數 */
export function parseTpexStockDay(json: unknown): Bar[] {
  const rows = (json as { tables?: { data?: string[][] }[] })?.tables?.[0]?.data;
  if (!Array.isArray(rows)) return [];
  const out: Bar[] = [];
  for (const r of rows) {
    const bar = toBar(parseRocDate(r[0] ?? ''), r[3], r[4], r[5], r[6], parseNum(r[1]));
    if (bar) out.push(bar);
  }
  return out;
}

export interface DayRow {
  code: string;
  bar: Bar;
}

/** 證交所 STOCK_DAY_ALL(全部上市個股單日資料) */
export function parseTwseDayAll(json: unknown): DayRow[] {
  if (!Array.isArray(json)) return [];
  const out: DayRow[] = [];
  for (const r of json as Record<string, string>[]) {
    const shares = parseNum(r.TradeVolume);
    const bar = toBar(
      parseRocCompact(r.Date ?? ''), r.OpeningPrice, r.HighestPrice, r.LowestPrice, r.ClosingPrice,
      shares === null ? null : sharesToLots(shares),
    );
    if (bar && r.Code) out.push({ code: r.Code, bar });
  }
  return out;
}

/** 櫃買 tpex_mainboard_daily_close_quotes(全部上櫃個股單日資料) */
export function parseTpexDayAll(json: unknown): DayRow[] {
  if (!Array.isArray(json)) return [];
  const out: DayRow[] = [];
  for (const r of json as Record<string, string>[]) {
    const shares = parseNum(r.TradingShares);
    const bar = toBar(
      parseRocCompact(r.Date ?? ''), r.Open, r.High, r.Low, r.Close,
      shares === null ? null : sharesToLots(shares),
    );
    if (bar && r.SecuritiesCompanyCode) out.push({ code: r.SecuritiesCompanyCode, bar });
  }
  return out;
}

/** 往前推 n 個月(含當月)的每月 1 號,由舊到新,格式 { y, m }。 */
export function lastMonths(todayIso: string, n: number): { y: number; m: number }[] {
  const [y0, m0] = todayIso.split('-').map(Number) as [number, number];
  const out: { y: number; m: number }[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const idx = y0 * 12 + (m0 - 1) - i;
    out.push({ y: Math.floor(idx / 12), m: (idx % 12) + 1 });
  }
  return out;
}
