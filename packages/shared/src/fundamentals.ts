import { parseNum } from './history';
import { FUNDAMENTAL_SIGNAL_TEXTS } from './fundamentals-texts';
import type { Direction, Signal, Strength } from './signals';

/**
 * 基本面:本益比/殖利率/股價淨值比、月營收、近四季 EPS、本益比河流圖與模型目標價。
 * 資料格式經 2026-10-18 實測確認:
 * - 證交所 BWIBBU_d(依日期查全部個股):欄位 [代號, 名稱, 收盤價, 殖利率(%), 股利年度, 本益比, 股價淨值比, 財報年/季];虧損公司本益比為空。
 * - 公開資訊觀測站 t21sc03 靜態頁(big5):每列 [代號, 名稱, 當月營收, 上月營收, 去年同月營收, 上月比較增減%, 去年同月增減%, 累計營收, 去年累計營收, 累計增減%, 備註],單位千元。
 * - 證交所 OpenAPI t187ap05_L:最新一個月的營收,欄位名稱為中文,資料年月為民國 "11509"。
 * - 證交所 OpenAPI t187ap06_L_ci(一般業綜合損益表):基本每股盈餘為「累計」值(第 2 季 = 上半年合計)。
 */

export interface ValuationDay {
  close: number | null;
  pe: number | null;
  pb: number | null;
  /** 殖利率(%) */
  dividendYield: number | null;
  /** 本益比所用的財報,例 "115/2" */
  fiscal: string | null;
}

/** 證交所 BWIBBU_d → 每檔當日估值。stat 非 OK 回傳 null。 */
export function parseBwibbuDay(json: unknown): Map<string, ValuationDay> | null {
  const j = json as { stat?: string; data?: unknown[][] };
  if (j?.stat !== 'OK' || !Array.isArray(j.data)) return null;
  const out = new Map<string, ValuationDay>();
  for (const r of j.data) {
    const code = String(r[0] ?? '').trim();
    if (!code) continue;
    out.set(code, {
      close: parseNum(r[2]),
      dividendYield: parseNum(r[3]),
      pe: parseNum(r[5]),
      pb: parseNum(r[6]),
      fiscal: typeof r[7] === 'string' && r[7].trim() ? r[7].trim() : null,
    });
  }
  return out;
}

export interface RevenueMonth {
  /** 千元 */
  revenue: number;
  prevMonth: number | null;
  lastYear: number | null;
  /** 月增率(%) */
  mom: number | null;
  /** 年增率(%) */
  yoy: number | null;
}

const stripTags = (s: string) => s.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();

/** 公開資訊觀測站 t21sc03 頁面(已解碼成字串)→ 每檔當月營收。 */
export function parseMopsRevenueHtml(html: string): Map<string, RevenueMonth> {
  const out = new Map<string, RevenueMonth>();
  for (const tr of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...tr[1]!.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => stripTags(m[1]!));
    if (cells.length < 10 || !/^\d{4,6}$/.test(cells[0]!)) continue;
    const revenue = parseNum(cells[2]);
    if (revenue === null) continue;
    out.set(cells[0]!, {
      revenue,
      prevMonth: parseNum(cells[3]),
      lastYear: parseNum(cells[4]),
      mom: parseNum(cells[5]),
      yoy: parseNum(cells[6]),
    });
  }
  return out;
}

export interface RevenueLatest extends RevenueMonth {
  /** YYYY-MM(西元) */
  yearMonth: string;
}

/** "11509" → "2026-09" */
export function rocYearMonth(s: string): string | null {
  const m = /^(\d{2,3})(\d{2})$/.exec(s.trim());
  return m ? `${Number(m[1]) + 1911}-${m[2]}` : null;
}

/** 證交所 OpenAPI t187ap05_L(最新月營收)→ 每檔。 */
export function parseRevenueOpenApi(json: unknown): Map<string, RevenueLatest> {
  const out = new Map<string, RevenueLatest>();
  if (!Array.isArray(json)) return out;
  for (const r of json as Record<string, string>[]) {
    const code = r['公司代號']?.trim();
    const yearMonth = rocYearMonth(r['資料年月'] ?? '');
    const revenue = parseNum(r['營業收入-當月營收']);
    if (!code || !yearMonth || revenue === null) continue;
    out.set(code, {
      yearMonth,
      revenue,
      prevMonth: parseNum(r['營業收入-上月營收']),
      lastYear: parseNum(r['營業收入-去年當月營收']),
      mom: parseNum(r['營業收入-上月比較增減(%)']),
      yoy: parseNum(r['營業收入-去年同月增減(%)']),
    });
  }
  return out;
}

export interface IncomeLatest {
  year: number;
  quarter: number;
  /** 累計(年初到該季)基本每股盈餘 */
  epsYtd: number;
}

/** 證交所 OpenAPI t187ap06_L_ci(一般業)→ 每檔最新一季的累計 EPS。 */
export function parseIncomeCi(json: unknown): Map<string, IncomeLatest> {
  const out = new Map<string, IncomeLatest>();
  if (!Array.isArray(json)) return out;
  for (const r of json as Record<string, string>[]) {
    const code = r['公司代號']?.trim();
    const y = parseNum(r['年度']);
    const q = parseNum(r['季別']);
    const eps = parseNum(r['基本每股盈餘（元）']);
    if (!code || y === null || q === null || eps === null) continue;
    out.set(code, { year: y + 1911, quarter: q, epsYtd: eps });
  }
  return out;
}

/** 累計 EPS → 單季 EPS:第 1 季即累計值;其餘 = 本季累計 − 上一季累計(缺上一季回傳 null)。 */
export function singleQuarterEps(epsYtd: number, quarter: number, prevYtd: number | null): number | null {
  if (quarter === 1) return epsYtd;
  return prevYtd === null ? null : Math.round((epsYtd - prevYtd) * 100) / 100;
}

// ───────── 本益比、目標價 ─────────

export interface PricePe {
  date: string;
  close: number | null;
  pe: number | null;
}

/** 線性內插百分位(0~1),sorted 需由小到大排序。 */
export function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return NaN;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (idx - lo);
}

/** 近四季 EPS(滾動合計)= 收盤價 ÷ 本益比;本益比無值(虧損)或非正數時為 null。 */
export const impliedEpsTtm = (close: number | null, pe: number | null) =>
  close !== null && pe !== null && pe > 0 ? close / pe : null;

/** 本益比歷史至少要有的資料點數(約一年的交易日)。 */
export const MIN_PE_POINTS = 240;

export type TargetStatus = 'ok' | 'insufficient_data' | 'loss_making';

export interface TargetPrice {
  status: TargetStatus;
  epsTtm: number | null;
  /** 保守 / 中性 / 樂觀 = 近四季 EPS × 過去本益比的 20% / 50% / 80% 百分位 */
  low: number | null;
  mid: number | null;
  high: number | null;
  p20: number | null;
  p50: number | null;
  p80: number | null;
  currentPe: number | null;
  /** 目前本益比在自身歷史中的位置(0~1:有多少比例的日子本益比比現在低) */
  peRank: number | null;
  points: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * 本益比河流圖法的模型目標價。series 由舊到新。
 * - 最新一筆本益比無值(虧損)→ loss_making(不適用本益比法)
 * - 有效本益比不足 MIN_PE_POINTS 筆 → insufficient_data(資料不足,不硬算)
 */
export function computeTargetPrice(series: PricePe[], minPoints = MIN_PE_POINTS): TargetPrice {
  const empty: TargetPrice = { status: 'insufficient_data', epsTtm: null, low: null, mid: null, high: null, p20: null, p50: null, p80: null, currentPe: null, peRank: null, points: 0 };
  const last = series[series.length - 1];
  if (!last) return empty;
  const pes = series.map((s) => s.pe).filter((v): v is number => v !== null && v > 0);
  const epsTtm = impliedEpsTtm(last.close, last.pe);
  if (epsTtm === null) return { ...empty, status: 'loss_making', points: pes.length };
  if (pes.length < minPoints) return { ...empty, epsTtm: r2(epsTtm), currentPe: last.pe, points: pes.length };

  const sorted = [...pes].sort((a, b) => a - b);
  const p20 = percentile(sorted, 0.2);
  const p50 = percentile(sorted, 0.5);
  const p80 = percentile(sorted, 0.8);
  return {
    status: 'ok',
    epsTtm: r2(epsTtm),
    low: r2(epsTtm * p20),
    mid: r2(epsTtm * p50),
    high: r2(epsTtm * p80),
    p20: r2(p20),
    p50: r2(p50),
    p80: r2(p80),
    currentPe: last.pe,
    peRank: sorted.filter((v) => v < last.pe!).length / sorted.length,
    points: pes.length,
  };
}

/** 河流圖三條帶:每天的近四季 EPS × 固定的本益比百分位。無法計算的日子為 null。 */
export function riverBands(series: PricePe[], levels: { p20: number; p50: number; p80: number }) {
  return series.map((s) => {
    const eps = impliedEpsTtm(s.close, s.pe);
    return { date: s.date, low: eps === null ? null : eps * levels.p20, mid: eps === null ? null : eps * levels.p50, high: eps === null ? null : eps * levels.p80 };
  });
}

// ───────── 基本面訊號(規格書 7.5) ─────────

export interface RevenueRow {
  /** YYYY-MM */
  yearMonth: string;
  yoy: number | null;
}

function make(key: string, direction: Direction, strength: Strength, vars: Record<string, string | number> = {}): Signal {
  const t = FUNDAMENTAL_SIGNAL_TEXTS[key]!;
  const fill = (s: string) => Object.entries(vars).reduce((acc, [k, v]) => acc.replaceAll(`{${k}}`, String(v)), s);
  return { key, category: '基本面', name: fill(t.name), direction, strength, explanation: fill(t.explanation), limitation: fill(t.limitation) };
}

/**
 * 基本面訊號。revenue 由舊到新(月營收年增率);valuation 為本益比歷史(由舊到新)。
 * - 營收年增:最新月年增率 > 20%(> 50% 強度 3);營收衰退:< −20%(< −50% 強度 3)
 * - 營收連續成長:最近 3 個月年增率皆 > 0
 * - 本益比偏低/偏高:目前本益比低於/高於自身過去本益比的 20%/80% 百分位(需有足夠歷史)
 */
export function fundamentalSignals(revenue: RevenueRow[], valuation: PricePe[]): Signal[] {
  const out: Signal[] = [];
  const latest = revenue[revenue.length - 1];
  if (latest?.yoy != null) {
    const y = latest.yoy;
    const v = { yoy: y.toFixed(1), month: latest.yearMonth };
    if (y > 20) out.push(make('revenue_yoy_up', '偏多', y > 50 ? 3 : 2, v));
    if (y < -20) out.push(make('revenue_yoy_down', '偏空', y < -50 ? 3 : 2, v));
  }
  const last3 = revenue.slice(-3);
  if (last3.length === 3 && last3.every((r) => r.yoy !== null && r.yoy > 0)) out.push(make('revenue_growth_streak', '偏多', 1));

  const t = computeTargetPrice(valuation);
  if (t.status === 'ok' && t.currentPe !== null && t.p20 !== null && t.p80 !== null) {
    const v = { pe: t.currentPe.toFixed(2), p20: t.p20.toFixed(2), p80: t.p80.toFixed(2) };
    if (t.currentPe < t.p20) out.push(make('pe_low', '偏多', 2, v));
    if (t.currentPe > t.p80) out.push(make('pe_high', '偏空', 2, v));
  }
  return out;
}
