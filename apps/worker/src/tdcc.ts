import { parseTdccCsv, taipeiParts } from '@zys/shared';
import { db } from './db';
import { selectAll } from './db-util';

const URL = 'https://opendata.tdcc.com.tw/getOD.ashx?id=1-5';
const KEEP_DAYS = 800;

/** 抓集保股權分散表(整個市場一個檔案),只留本站有的股票,寫入 holders_weekly。每週一次即可,重複執行不會出錯。 */
export async function runTdccUpdate(): Promise<{ ready: boolean; rows: number; date: string | null }> {
  const res = await fetch(URL, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`集保股權分散表 HTTP ${res.status}`);
  const weeks = parseTdccCsv(await res.text());
  if (weeks.length < 500) throw new Error(`集保股權分散表只解析到 ${weeks.length} 檔(來源格式可能改了)`);
  const stocks = await selectAll<{ code: string }>((f, t) => db.from('stocks').select('code').eq('is_active', true).order('code').range(f, t));
  const have = new Set(stocks.map((s) => s.code));
  const rows = weeks.filter((w) => have.has(w.code)).map((w) => ({ code: w.code, data_date: w.date, big1000: w.big1000, big400: w.big400, retail: w.retail, holders: w.holders }));
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await db.from('holders_weekly').upsert(rows.slice(i, i + 500), { onConflict: 'code,data_date' });
    if (error) throw new Error(`holders_weekly 寫入失敗: ${error.message}`);
  }
  // 只保留約 2 年
  const cutoff = new Date(Date.parse(`${taipeiParts().date}T00:00:00Z`) - KEEP_DAYS * 86_400_000).toISOString().slice(0, 10);
  await db.from('holders_weekly').delete().lt('data_date', cutoff);
  return { ready: true, rows: rows.length, date: weeks[0]?.date ?? null };
}
