import { parseTpexDayAll, parseTwseDayAll, type DayRow } from '@zys/shared';
import { computeAndStore, upsertBars } from './compute';
import { db } from './db';
import { fetchJson } from './http';
import { runRetention } from './retention';
import { buildChartPatternStats, buildPatternStats, storeChartPatternStats, storePatternStats } from './pattern-stats';

/**
 * 收盤後更新當日日 K 並重算指標與訊號。
 * 回傳 ready=false 代表來源還沒公布今天的資料(稍後重試)。
 */
export async function runDailyUpdate(today: string): Promise<{ ready: boolean; updated: number }> {
  const { data: stocks, error } = await db.from('stocks').select('code').eq('is_active', true);
  if (error) throw new Error(`讀取股票清單失敗: ${error.message}`);
  const wanted = new Set((stocks ?? []).map((s) => s.code as string));

  const twse: DayRow[] = parseTwseDayAll(await fetchJson('https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL'));
  const tpex: DayRow[] = parseTpexDayAll(await fetchJson('https://www.tpex.org.tw/openapi/v1/tpex_mainboard_daily_close_quotes'));

  const todays = [...twse, ...tpex].filter((r) => r.bar.date === today && wanted.has(r.code));
  // 一檔都沒有今天的資料 → 來源尚未更新(或今天休市)
  if (todays.length === 0) return { ready: false, updated: 0 };

  for (const r of todays) {
    await upsertBars(r.code, [r.bar]);
    await computeAndStore(r.code);
  }
  // 日 K 更新後重算型態歷史統計(失敗不影響日 K 更新本身)
  try {
    await storePatternStats(await buildPatternStats());
    await storeChartPatternStats(await buildChartPatternStats());
  } catch (e) {
    console.error('[型態統計] 更新失敗:', e instanceof Error ? e.message : e);
  }
  // 資料保留:自動清掉過舊的資料(失敗不影響日 K 更新本身)
  try {
    const removed = await runRetention();
    const n = Object.values(removed).reduce((a, b) => a + b, 0);
    if (n > 0) console.log(`[清理] 已清掉 ${n} 筆過舊資料`, removed);
  } catch (e) {
    console.error('[清理] 失敗:', e instanceof Error ? e.message : e);
  }
  return { ready: true, updated: todays.length };
}
