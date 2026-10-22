import { parseBfi82u, taipeiParts } from '@zys/shared';
import { db } from './db';
import { fetchJson } from './http';

/** 全市場三大法人買賣金額(證交所 BFI82U)。date = YYYY-MM-DD;休市或尚未公布回傳 null。 */
export async function fetchMarketFlows(date: string) {
  const r = parseBfi82u(await fetchJson(`https://www.twse.com.tw/rwd/zh/fund/BFI82U?dayDate=${date.replaceAll('-', '')}&type=day&response=json`));
  return r.date === date && r.rows.length >= 5 ? r.rows : null;
}

export async function saveMarketFlows(date: string, rows: { investor: string; buy: number; sell: number; net: number }[]) {
  const { error } = await db.from('market_flows').upsert(rows.map((r) => ({ date, ...r })), { onConflict: 'date,investor' });
  if (error) throw new Error(`market_flows 寫入失敗: ${error.message}`);
}

/** 每日更新(收盤後約 16:00 起公布);還沒公布回傳 ready=false,等下一個時段 */
export async function runMarketFlowsUpdate(date: string): Promise<{ ready: boolean; rows: number }> {
  const rows = await fetchMarketFlows(date);
  if (!rows) return { ready: false, rows: 0 };
  await saveMarketFlows(date, rows);
  return { ready: true, rows: rows.length };
}

/** 回補:沿用台積電日 K 的交易日清單(最近 days 個交易日),已存在的日期跳過;可中斷重跑 */
export async function backfillMarketFlows(days: number): Promise<{ done: number; skipped: number; failed: string[] }> {
  const { data: bars } = await db.from('daily_bars').select('date').eq('code', '2330').order('date', { ascending: false }).limit(days);
  const dates = (bars ?? []).map((b) => b.date as string);
  const { data: have } = await db.from('market_flows').select('date').eq('investor', 'total').gte('date', dates.at(-1) ?? '1970-01-01');
  const exist = new Set((have ?? []).map((r) => r.date as string));
  let done = 0;
  let skipped = 0;
  const failed: string[] = [];
  for (const d of dates) {
    if (exist.has(d) || d > taipeiParts().date) {
      skipped++;
      continue;
    }
    try {
      const rows = await fetchMarketFlows(d);
      if (!rows) throw new Error('沒有資料');
      await saveMarketFlows(d, rows);
      done++;
    } catch (e) {
      failed.push(`${d}:${e instanceof Error ? e.message : e}`);
    }
  }
  return { done, skipped, failed };
}
