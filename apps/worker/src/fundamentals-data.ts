import {
  fundamentalSignals,
  parseBwibbuDay,
  parseIncomeCi,
  parseMopsRevenueHtml,
  parseRevenueOpenApi,
  singleQuarterEps,
  type PricePe,
  type RevenueLatest,
  type RevenueMonth,
  type RevenueRow,
  type ValuationDay,
} from '@zys/shared';
import { db } from './db';
import { selectAll } from './db-util';
import { env } from './env';
import { fetchJson } from './http';

const compact = (iso: string) => iso.replaceAll('-', '');
const UA = 'Mozilla/5.0 (compatible; zhengyanshe-edu/1.0)';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 證交所依日期查全部個股的本益比、殖利率、股價淨值比。休市或尚未公布回傳 null。 */
export async function fetchValuationDay(date: string): Promise<Map<string, ValuationDay> | null> {
  return parseBwibbuDay(await fetchJson(`https://www.twse.com.tw/rwd/zh/afterTrading/BWIBBU_d?date=${compact(date)}&selectType=ALL&response=json`));
}

export async function upsertValuation(date: string, wanted: Set<string>, map: Map<string, ValuationDay>): Promise<number> {
  const rows = [...wanted]
    .filter((code) => map.has(code))
    .map((code) => {
      const v = map.get(code)!;
      return { code, date, pe: v.pe, pb: v.pb, dividend_yield: v.dividendYield };
    });
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await db.from('valuation_daily').upsert(rows.slice(i, i + 200));
    if (error) throw new Error(`寫入 valuation_daily 失敗: ${error.message}`);
  }
  return rows.length;
}

/** 公開資訊觀測站某月份全部上市公司月營收(big5 靜態頁)。頁面不存在回傳 null。 */
export async function fetchMopsRevenue(year: number, month: number): Promise<Map<string, RevenueMonth> | null> {
  const url = `https://mopsov.twse.com.tw/nas/t21/sii/t21sc03_${year - 1911}_${month}_0.html`;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await sleep(env.twseMinGapMs);
      const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30_000) });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const map = parseMopsRevenueHtml(new TextDecoder('big5').decode(await res.arrayBuffer()));
      return map.size > 0 ? map : null;
    } catch (e) {
      if (attempt === 2) throw e;
      await sleep(1000 * 2 ** attempt);
    }
  }
  return null;
}

export async function upsertRevenue(yearMonth: string, wanted: Set<string>, map: Map<string, RevenueMonth>): Promise<number> {
  const rows = [...wanted]
    .filter((code) => map.has(code))
    .map((code) => {
      const r = map.get(code)!;
      return { code, year_month: yearMonth, revenue: r.revenue, yoy: r.yoy, mom: r.mom };
    });
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await db.from('monthly_revenue').upsert(rows.slice(i, i + 200));
    if (error) throw new Error(`寫入 monthly_revenue 失敗: ${error.message}`);
  }
  return rows.length;
}

/** 證交所 OpenAPI 的最新一個月營收(全部上市公司)。 */
export async function fetchRevenueLatest(): Promise<Map<string, RevenueLatest>> {
  return parseRevenueOpenApi(await fetchJson('https://openapi.twse.com.tw/v1/opendata/t187ap05_L'));
}

/** 證交所 OpenAPI 一般業最新一季損益表 → 寫入 eps_quarterly(累計與換算後的單季)。 */
export async function updateEpsLatest(wanted: Set<string>): Promise<number> {
  const map = parseIncomeCi(await fetchJson('https://openapi.twse.com.tw/v1/opendata/t187ap06_L_ci'));
  let n = 0;
  for (const code of wanted) {
    const inc = map.get(code);
    if (!inc) continue;
    let prevYtd: number | null = null;
    if (inc.quarter > 1) {
      const { data } = await db.from('eps_quarterly').select('eps_ytd').eq('code', code).eq('year_quarter', `${inc.year}Q${inc.quarter - 1}`).maybeSingle();
      prevYtd = data?.eps_ytd === null || data?.eps_ytd === undefined ? null : Number(data.eps_ytd);
    }
    const { error } = await db.from('eps_quarterly').upsert({
      code,
      year_quarter: `${inc.year}Q${inc.quarter}`,
      eps: singleQuarterEps(inc.epsYtd, inc.quarter, prevYtd),
      eps_ytd: inc.epsYtd,
    });
    if (error) throw new Error(`寫入 eps_quarterly 失敗: ${error.message}`);
    n++;
  }
  return n;
}

/** 啟用中且為上市的股票代號。 */
export async function wantedCodes(): Promise<Set<string>> {
  const rows = await selectAll<{ code: string }>((a, b) => db.from('stocks').select('code').eq('is_active', true).eq('market', 'tse').order('code').range(a, b));
  return new Set(rows.map((s) => s.code));
}

/** 讀出某檔的估值歷史與月營收,並算出基本面訊號與目標價所需的序列(由舊到新)。 */
export async function loadFundamentalInputs(code: string, closeByDate: Map<string, number>) {
  const [v, r] = await Promise.all([
    db.from('valuation_daily').select('date, pe').eq('code', code).order('date', { ascending: false }).limit(400),
    db.from('monthly_revenue').select('year_month, yoy').eq('code', code).order('year_month', { ascending: false }).limit(24),
  ]);
  if (v.error) throw new Error(`讀取 ${code} 估值失敗: ${v.error.message}`);
  if (r.error) throw new Error(`讀取 ${code} 營收失敗: ${r.error.message}`);
  const series: PricePe[] = (v.data ?? [])
    .map((x) => ({ date: x.date as string, close: closeByDate.get(x.date as string) ?? null, pe: x.pe === null ? null : Number(x.pe) }))
    .reverse();
  const revenue: RevenueRow[] = (r.data ?? []).map((x) => ({ yearMonth: x.year_month as string, yoy: x.yoy === null ? null : Number(x.yoy) })).reverse();
  return { series, revenue };
}

export { fundamentalSignals };
