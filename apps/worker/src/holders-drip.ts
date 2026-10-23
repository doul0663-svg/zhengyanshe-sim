import { db } from './db';
import { selectAll } from './db-util';
import { importHoldersHistory } from './import-holders-history';

/**
 * 慢慢補全部股票的集保大戶歷史:每次只補「還沒有歷史」的前 batch 檔(每頁間隔 gapMs 秒),每天跑一次,
 * 全部補完後這個工作就什麼都不做。來源是第三方個人網站(神秘金字塔),所以量小、間隔長、只在深夜跑。
 */
export async function runHoldersDrip(batch = 60, weeks = 8, gapMs = 8000): Promise<{ done: number; remaining: number }> {
  const stocks = await selectAll<{ code: string }>((f, t) => db.from('stocks').select('code').eq('is_active', true).eq('is_etf', false).order('code').range(f, t));
  const counts = new Map<string, number>();
  const rows = await selectAll<{ code: string }>((f, t) => db.from('holders_weekly').select('code').order('code').range(f, t));
  for (const r of rows) counts.set(r.code, (counts.get(r.code) ?? 0) + 1);
  const todo = stocks.map((s) => s.code).filter((c) => (counts.get(c) ?? 0) <= 1);
  // 有些股票來源網站可能沒有資料,永遠補不到;所以不是每次都從頭取,而是依日期輪流往後取,避免卡在同一批
  const day = Math.floor(Date.now() / 86_400_000);
  const start = todo.length > batch ? (day * batch) % todo.length : 0;
  const pick = [...todo.slice(start), ...todo.slice(0, start)].slice(0, batch);
  const added = pick.length ? await importHoldersHistory(pick, weeks, gapMs) : 0;
  return { done: added, remaining: Math.max(0, todo.length - pick.length) };
}
