import { lastMonths, taipeiParts } from '@zys/shared';
import { db } from './db';
import {
  fetchMopsRevenue,
  fetchRevenueLatest,
  fetchValuationDay,
  updateEpsLatest,
  upsertRevenue,
  upsertValuation,
  wantedCodes,
} from './fundamentals-data';

/**
 * 一次性回補基本面資料:
 *  1. 月營收:公開資訊觀測站近 13 個月 + 證交所最新月(約 1 分鐘)
 *  2. 本益比、殖利率、股價淨值比:證交所依日期查全部個股,約 252 個交易日(每天 1 次請求、間隔 3 秒,約 13 分鐘)
 *  3. 最新一季 EPS(需要先執行 eps_ytd 的 SQL;沒執行會略過並提示)
 * 已有資料的日期會略過,可中斷後重跑。用法:npm run backfill-fundamentals -w @zys/worker
 */
const wanted = await wantedCodes();
const today = taipeiParts().date;
console.log(`股票 ${wanted.size} 檔`);

// 1. 月營收
console.log('\n[1/3] 月營收');
for (const { y, m } of lastMonths(today, 14)) {
  const ym = `${y}-${String(m).padStart(2, '0')}`;
  const { count } = await db.from('monthly_revenue').select('*', { count: 'exact', head: true }).eq('year_month', ym);
  if ((count ?? 0) >= Math.min(40, wanted.size)) continue;
  const map = await fetchMopsRevenue(y, m);
  if (!map) {
    console.log(`${ym}:觀測站尚無此月份資料`);
    continue;
  }
  console.log(`${ym}:${await upsertRevenue(ym, wanted, map)} 檔`);
}
// 最新月(證交所 OpenAPI;觀測站的當月頁面可能尚未產生)
const latest = await fetchRevenueLatest();
const byMonth = new Map<string, Map<string, { revenue: number; prevMonth: number | null; lastYear: number | null; mom: number | null; yoy: number | null }>>();
for (const [code, r] of latest) {
  if (!byMonth.has(r.yearMonth)) byMonth.set(r.yearMonth, new Map());
  byMonth.get(r.yearMonth)!.set(code, r);
}
for (const [ym, map] of byMonth) console.log(`${ym}(證交所最新):${await upsertRevenue(ym, wanted, map)} 檔`);

// 2. 本益比等估值
console.log('\n[2/3] 本益比、殖利率、股價淨值比');
const { data: dates, error } = await db.from('daily_bars').select('date').eq('code', '2330').order('date', { ascending: false }).limit(300);
if (error) throw error;
let done = 0;
for (const { date } of dates ?? []) {
  const { count } = await db.from('valuation_daily').select('*', { count: 'exact', head: true }).eq('date', date as string);
  if ((count ?? 0) >= Math.min(40, wanted.size)) continue;
  try {
    const map = await fetchValuationDay(date as string);
    if (map) await upsertValuation(date as string, wanted, map);
    done++;
    if (done % 20 === 0) console.log(`${date}:已補 ${done} 天`);
  } catch (e) {
    console.error(`${date} 失敗:`, e instanceof Error ? e.message : e);
  }
}

// 3. EPS
console.log('\n[3/3] 最新一季 EPS');
try {
  console.log(`寫入 ${await updateEpsLatest(wanted)} 檔`);
} catch (e) {
  console.error('EPS 略過:', e instanceof Error ? e.message : e, '(若是找不到 eps_ytd 欄位,請先執行第六份 SQL)');
}
console.log('\n回補完成');
