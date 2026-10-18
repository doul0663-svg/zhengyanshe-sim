import { computeAndStore } from './compute';
import { db } from './db';

/** 對所有啟用中的股票重算指標與訊號(不抓外部資料,只用資料庫內的日 K)。 */
const { data: stocks, error } = await db.from('stocks').select('code').eq('is_active', true).order('code');
if (error) throw error;
for (const s of stocks ?? []) {
  const r = await computeAndStore(s.code);
  console.log(`${s.code}:${r.bars} 根日 K,今日訊號 ${r.signals} 則`);
}
console.log('重算完成');
