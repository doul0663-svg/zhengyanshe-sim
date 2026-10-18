import { parseIndexHist, type IndexBar } from '@zys/shared';
import { db } from './db';
import { fetchJson } from './http';

const URL = (yyyymm: string) => `https://www.twse.com.tw/rwd/zh/TAIEX/MI_5MINS_HIST?date=${yyyymm}01&response=json`;

/** 'YYYY-MM-DD' 往前 back 個月的 'YYYYMM' */
export function monthsBack(date: string, back: number): string {
  const [y, m] = date.split('-').map(Number) as [number, number];
  const idx = y * 12 + (m - 1) - back;
  return `${Math.floor(idx / 12)}${String((idx % 12) + 1).padStart(2, '0')}`;
}

/** 抓指定月份(YYYYMM,可多個)的加權指數每日開高低收並寫入 index_daily。回傳寫入筆數。 */
export async function updateIndexMonths(months: string[]): Promise<{ count: number; latest: string | null }> {
  const rows: IndexBar[] = [];
  for (const ym of months) rows.push(...parseIndexHist(await fetchJson(URL(ym))));
  if (rows.length) {
    const { error } = await db.from('index_daily').upsert(rows.map((r) => ({ date: r.date, open: r.open, high: r.high, low: r.low, close: r.close })), { onConflict: 'date' });
    if (error) throw new Error(`index_daily 寫入失敗: ${error.message}`);
  }
  return { count: rows.length, latest: rows.map((r) => r.date).sort().at(-1) ?? null };
}

/** 收盤後更新當月加權指數(月初同時補上個月,避免跨月漏掉)。來源還沒有 date 這一天的資料就回傳 ready=false。 */
export async function runIndexUpdate(date: string): Promise<{ ready: boolean; count: number }> {
  const months = [monthsBack(date, 0)];
  if (Number(date.slice(8, 10)) <= 5) months.unshift(monthsBack(date, 1));
  const r = await updateIndexMonths(months);
  return { ready: r.latest !== null && r.latest >= date, count: r.count };
}
