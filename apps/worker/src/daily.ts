import { parseMiIndexDay, parseTpexDayAll, parseTwseDayAll, taipeiParts, type DayRow } from '@zys/shared';
import { computeMany, upsertBarsBulk } from './compute';
import { db } from './db';
import { selectAll } from './db-util';
import { fetchJson } from './http';
import { fetchTpexDay } from './tpex-data';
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
  // 上櫃:優先用可指定日期的介面;失敗或還沒公布再退回 openapi 的當日清單(日期對不上的會在下面被過濾掉)
  let tpex: DayRow[] = [];
  try {
    tpex = await fetchTpexDay(today);
  } catch (e) {
    console.error('[日K] 上櫃指定日期介面失敗,改用 openapi:', e instanceof Error ? e.message : e);
  }
  if (tpex.length === 0) tpex = parseTpexDayAll(await fetchJson('https://www.tpex.org.tw/openapi/v1/tpex_mainboard_daily_close_quotes'));

  const todays = [...twse, ...tpex].filter((r) => r.bar.date === today && wanted.has(r.code));
  // 一檔都沒有今天的資料 → 來源尚未更新(或今天休市)
  if (todays.length === 0) return { ready: false, updated: 0 };
  // 上市(主要市場)今天的資料還沒公布 → 絕不能只寫上櫃就記為完成,否則之後的時段會跳過,上市整天缺漏(2026-12-02 實際發生過)
  if (!twse.some((r) => r.bar.date === today)) return { ready: false, updated: 0 };
  // 有啟用的上櫃股票,但上櫃今天的資料還沒公布 → 等下一個時段(FINAL=1 當天最後一次機會才只寫上市的,避免上櫃整天缺漏)
  if (process.env.FINAL !== '1' && tpex.every((t) => t.bar.date !== today) && (await hasActiveOtc())) return { ready: false, updated: 0 };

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
  // 14:00–14:30 還有盤後定價交易,太早抓到的成交量會少算(2026-12 實測少約 3%)。
  // 14:35 前的那次先寫入讓畫面有價格,但不算完成,下一個時段會再抓一次、覆蓋成完整的成交量。
  const p = taipeiParts();
  const early = p.date === today && p.minutesOfDay < 14 * 60 + 35 && process.env.FINAL !== '1';
  return { ready: !early, updated: todays.length };
}

async function hasActiveOtc(): Promise<boolean> {
  const { count } = await db.from('stocks').select('code', { count: 'exact', head: true }).eq('is_active', true).eq('market', 'otc');
  return (count ?? 0) > 0;
}
