import { db } from './db';
import { fetchInstitutional, fetchMarginDay, upsertChips, wantedTseCodes } from './chips-data';

/**
 * 一次性回補近一年的三大法人與融資融券。交易日以資料庫內 2330 的日 K 日期為準(就是實際開市的日子)。
 * 每個交易日要 2 次請求、間隔 3 秒,約 252 天 × 6 秒 ≈ 25 分鐘。已有資料的日期會略過,可中斷後重跑。
 * 用法:npm run backfill-chips -w @zys/worker
 */
const { data: dates, error } = await db
  .from('daily_bars')
  .select('date')
  .eq('code', '2330')
  .order('date', { ascending: false })
  .limit(300);
if (error) throw error;

const wanted = await wantedTseCodes();
const list = (dates ?? []).map((d) => d.date as string);
console.log(`準備回補 ${list.length} 個交易日、${wanted.size} 檔股票`);

let done = 0;
for (const date of list) {
  const { count } = await db.from('chips_daily').select('*', { count: 'exact', head: true }).eq('date', date).not('margin_balance', 'is', null).not('foreign_net', 'is', null);
  if ((count ?? 0) >= Math.min(40, wanted.size)) continue; // 這天已經補過
  try {
    const inst = await fetchInstitutional(date);
    const margin = await fetchMarginDay(date);
    const n = await upsertChips(date, wanted, inst, margin);
    done++;
    if (done % 10 === 0 || n === 0) console.log(`${date}:${n} 檔${inst ? '' : '(法人無資料)'}${margin ? '' : '(融資券無資料)'};已補 ${done} 天`);
  } catch (e) {
    console.error(`${date} 失敗:`, e instanceof Error ? e.message : e);
  }
}
console.log('回補完成');
