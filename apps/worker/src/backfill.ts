import { taipeiParts } from '@zys/shared';
import { db } from './db';
import { backfillStock } from './history';

/**
 * 一次性回補歷史日 K 並計算指標。
 * 用法:npm run backfill -w @zys/worker            (全部啟用中的股票)
 *       npm run backfill -w @zys/worker -- 2330 2317   (只補指定代號)
 * 已有 200 根以上日 K 的股票會略過;加 --force 強制重抓。
 */
const args = process.argv.slice(2);
const force = args.includes('--force');
const only = args.filter((a) => !a.startsWith('--'));

const { data: stocks, error } = await db.from('stocks').select('code, market').eq('is_active', true).order('code');
if (error) throw error;
const list = (stocks ?? []).filter((s) => only.length === 0 || only.includes(s.code));
const today = taipeiParts().date;

console.log(`準備回補 ${list.length} 檔(每次請求間隔約 3 秒,每檔約 40 秒,請耐心等候)`);
let done = 0;
for (const s of list) {
  const { count } = await db.from('daily_bars').select('*', { count: 'exact', head: true }).eq('code', s.code);
  if (!force && (count ?? 0) >= 200) {
    console.log(`${s.code} 已有 ${count} 根日 K,略過`);
    continue;
  }
  try {
    await backfillStock(s.code, s.market, today);
  } catch (e) {
    console.error(`${s.code} 回補失敗:`, e instanceof Error ? e.message : e);
  }
  done++;
  console.log(`進度 ${done}/${list.length}`);
}
console.log('回補完成');
