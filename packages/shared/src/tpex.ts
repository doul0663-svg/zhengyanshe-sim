import type { InstitutionalDay, MarginDay } from './chips';
import type { ValuationDay } from './fundamentals';
import { parseNum, type DayRow } from './history';

/**
 * 櫃買中心(TPEx,上櫃股票)的盤後資料解析。格式和證交所不同,欄位依標題名稱找位置(不寫死順序)。
 * 日期參數用民國年(例 115/10/16);查詢網址見 apps/worker/src/tpex-data.ts。
 */

const lots = (shares: number) => Math.round(shares / 1000);
const clean = (s: unknown) => String(s ?? '').replace(/<br\s*\/?>/gi, '').replace(/\s+/g, '').trim();
const isStockCode = (c: string) => /^\d{4}$/.test(c);

type Table = { fields?: string[]; data?: unknown[][]; date?: string };

function firstTable(json: unknown): { table: Table; date: string | null } | null {
  const j = json as { stat?: string; date?: string; tables?: Table[] };
  const table = j?.tables?.[0];
  if (!table || !Array.isArray(table.fields) || !Array.isArray(table.data)) return null;
  // 頂層 date 是西元 YYYYMMDD(部分介面沒有);表內 date 是民國 YYY/MM/DD
  const top = /^(\d{4})(\d{2})(\d{2})$/.exec(String(j.date ?? ''));
  const roc = /^(\d{2,3})\/(\d{2})\/(\d{2})$/.exec(String(table.date ?? ''));
  const date = top ? `${top[1]}-${top[2]}-${top[3]}` : roc ? `${Number(roc[1]) + 1911}-${roc[2]}-${roc[3]}` : null;
  return { table, date };
}

/** 上櫃每日收盤行情(otc 介面,可指定日期)→ 每檔日 K。只留 4 碼股票,沒成交的略過;成交股數換成張。 */
export function parseTpexOtcDay(json: unknown): { date: string | null; rows: DayRow[] } {
  const t = firstTable(json);
  if (!t) return { date: null, rows: [] };
  const names = t.table.fields!.map(clean);
  const idx = (n: string) => names.indexOf(n);
  const [iCode, iClose, iOpen, iHigh, iLow, iVol] = ['代號', '收盤', '開盤', '最高', '最低', '成交股數'].map(idx);
  if ([iCode, iClose, iOpen, iHigh, iLow, iVol].some((i) => i === undefined || i < 0) || !t.date) return { date: t.date, rows: [] };
  const rows: DayRow[] = [];
  for (const r of t.table.data!) {
    const code = clean(r[iCode!]);
    const open = parseNum(r[iOpen!]);
    const high = parseNum(r[iHigh!]);
    const low = parseNum(r[iLow!]);
    const close = parseNum(r[iClose!]);
    const shares = parseNum(r[iVol!]);
    if (!isStockCode(code) || open === null || high === null || low === null || close === null || shares === null || close <= 0) continue;
    rows.push({ code, bar: { date: t.date, open, high, low, close, volume: lots(shares) } });
  }
  return { date: t.date, rows };
}

/**
 * 上櫃三大法人買賣超 → 每檔外資、投信、自營商買賣超(張)。
 * 欄位依序:代號、名稱、外資不含自營(買/賣/超)、外資自營(買/賣/超)、外資合計(買/賣/超)、投信(買/賣/超)、自營自行、自營避險、自營合計(買/賣/超)、三大法人合計。
 * 外資取「外資及陸資合計」、自營商取「自營商合計」,和上市的算法一致。
 */
export function parseTpexInstitutional(json: unknown): Map<string, InstitutionalDay> | null {
  const t = firstTable(json);
  if (!t || t.table.fields!.length < 24) return null;
  const out = new Map<string, InstitutionalDay>();
  for (const r of t.table.data!) {
    const code = clean(r[0]);
    const foreign = parseNum(r[10]);
    const trust = parseNum(r[13]);
    const dealer = parseNum(r[22]);
    if (!isStockCode(code) || foreign === null || trust === null || dealer === null) continue;
    out.set(code, { foreign: lots(foreign), trust: lots(trust), dealer: lots(dealer) });
  }
  return out.size > 0 ? out : null;
}

/** 上櫃融資融券餘額 → 每檔融資、融券今日餘額(張)。 */
export function parseTpexMargin(json: unknown): Map<string, MarginDay> | null {
  const t = firstTable(json);
  if (!t) return null;
  const names = t.table.fields!.map(clean);
  const iCode = names.indexOf('代號');
  const iMargin = names.indexOf('資餘額');
  const iShort = names.indexOf('券餘額');
  if (iCode < 0 || iMargin < 0 || iShort < 0) return null;
  const out = new Map<string, MarginDay>();
  for (const r of t.table.data!) {
    const code = clean(r[iCode]);
    const margin = parseNum(r[iMargin]);
    const short = parseNum(r[iShort]);
    if (!isStockCode(code) || margin === null || short === null) continue;
    out.set(code, { margin, short });
  }
  return out.size > 0 ? out : null;
}

/** 上櫃本益比、殖利率、股價淨值比(沒有收盤價欄位,close 為 null)。 */
export function parseTpexValuation(json: unknown): Map<string, ValuationDay> | null {
  const t = firstTable(json);
  if (!t) return null;
  const names = t.table.fields!.map(clean);
  const [iCode, iPe, iYield, iPb, iFiscal] = ['股票代號', '本益比', '殖利率(%)', '股價淨值比', '財報年/季'].map((n) => names.indexOf(n));
  if ([iCode, iPe, iYield, iPb].some((i) => i === undefined || i < 0)) return null;
  const out = new Map<string, ValuationDay>();
  for (const r of t.table.data!) {
    const code = clean(r[iCode!]);
    if (!isStockCode(code)) continue;
    out.set(code, {
      close: null,
      pe: parseNum(r[iPe!]),
      pb: parseNum(r[iPb!]),
      dividendYield: parseNum(r[iYield!]),
      fiscal: iFiscal !== undefined && iFiscal >= 0 && clean(r[iFiscal]) ? clean(r[iFiscal]) : null,
    });
  }
  return out.size > 0 ? out : null;
}

/** 櫃買 openapi 上櫃公司基本資料(mopsfin_t187ap03_O)→ 代號對應簡稱與產業別代碼。只留 4 碼。 */
export function parseTpexCompanies(json: unknown): Map<string, { name: string; industry: string }> {
  const out = new Map<string, { name: string; industry: string }>();
  if (!Array.isArray(json)) return out;
  for (const r of json as Record<string, string>[]) {
    const code = String(r.SecuritiesCompanyCode ?? '').trim();
    if (!isStockCode(code)) continue;
    out.set(code, { name: String(r.CompanyAbbreviation ?? r.CompanyName ?? '').trim(), industry: String(r.SecuritiesIndustryCode ?? '').trim() });
  }
  return out;
}
