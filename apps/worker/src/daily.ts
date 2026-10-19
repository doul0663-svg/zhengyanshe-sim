import { parseMiIndexDay, parseTpexDayAll, parseTwseDayAll, type DayRow } from '@zys/shared';
import { computeMany, upsertBarsBulk } from './compute';
import { db } from './db';
import { selectAll } from './db-util';
import { fetchJson } from './http';
import { runRetention } from './retention';
import { isCore } from './universe';
import { buildChartPatternStats, buildPatternStats, storeChartPatternStats, storePatternStats } from './pattern-stats';

/**
 * 收盤後更新當日日 K 並重算指標與訊號。
 * 回傳 ready=false 代表來源還沒公布今天的資料(稍後重試)。
 */
export async function runDailyUpdate(today: string): Promise<{ ready: boolean; updated: number }> {
  const stocks = await selectAll<{ code: string }>((a, b) => db.from('stocks').select('code').eq('is_active', true).order('code').range(a, b));
  const wanted = new Set(stocks.map((s) => s.code));

  // 證交所 openapi 的 STOCK_DAY_ALL 常常到半夜還是前一天的資料(2026-10-19 實測),所以優先用 MI_INDEX(收盤後不久就有);失敗或日期不對再退回 STOCK_DAY_ALL
  let twse: DayRow[] = [];
  try {
    const mi = parseMiIndexDay(await fetchJson(`https://www.twse.com.tw/rwd/zh/afterTrading/MI_INDEX?date=${today.replaceAll('-', '')}&type=ALLBUT0999&response=json`));
    if (mi.date === today) twse = mi.rows;
  } catch (e) {
    console.error('[日K] MI_INDEX 失敗,改用 STOCK_DAY_ALL:', e instanceof Error ? e.message : e);
  }
  if (twse.length === 0) twse = parseTwseDayAll(await fetchJson('https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL'));
  const tpex: DayRow[] = parseTpexDayAll(await fetchJson('https://www.tpex.org.tw/openapi/v1/tpex_mainboard_daily_close_quotes'));

  const todays = [...twse, ...tpex].filter((r) => r.bar.date === today && wanted.has(r.code));
  // 一檔都沒有今天的資料 → 來源尚未更新(或今天休市)
  if (todays.length === 0) return { ready: false, updated: 0 };

  // 全部啟用的股票:日 K 一次批次寫入;指標與訊號只對「核心股」逐檔重算,擴充層每晚由 extended 工作批次計算
  await upsertBarsBulk(todays.map((r) => ({ code: r.code, ...r.bar })));
  const core = todays.filter((r) => isCore(r.code)).map((r) => r.code);
  const { failed } = await computeMany(core, 4);
  if (failed.length > 0) throw new Error(`${failed.length} 檔重算失敗:${failed.slice(0, 3).map((f) => `${f.code} ${f.message}`).join(';')}`);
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
