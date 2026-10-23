import { parseMarketMargin } from '@zys/shared';
import { db } from './db';
import { fetchJson } from './http';

/** 全市場(上市)融資餘額、融券餘額與融資金額(證交所 MI_MARGN 信用交易統計)。還沒公布回傳 false。 */
export async function runMarketMarginUpdate(date: string): Promise<{ ready: boolean }> {
  const r = parseMarketMargin(await fetchJson(`https://www.twse.com.tw/rwd/zh/marginTrading/MI_MARGN?date=${date.replaceAll('-', '')}&selectType=MS&response=json`));
  if (!r || r.date !== date || r.marginLots <= 0) return { ready: false };
  const { error } = await db.from('market_margin').upsert({ date, margin_lots: r.marginLots, short_lots: r.shortLots, margin_amount_k: r.marginAmountK }, { onConflict: 'date' });
  if (error) throw new Error(`market_margin 寫入失敗: ${error.message}`);
  return { ready: true };
}

/** 回補最近 days 個交易日(沿用台積電日 K 的日期),已有的跳過;可中斷重跑 */
export async function backfillMarketMargin(days: number): Promise<{ done: number; skipped: number; failed: string[] }> {
  const { data: bars } = await db.from('daily_bars').select('date').eq('code', '2330').order('date', { ascending: false }).limit(days);
  const dates = (bars ?? []).map((b) => b.date as string).reverse();
  const { data: ex } = await db.from('market_margin').select('date').gte('date', dates[0] ?? '1970-01-01');
  const exist = new Set((ex ?? []).map((r) => r.date as string));
  let done = 0;
  let skipped = 0;
  const failed: string[] = [];
  for (const d of dates) {
    if (exist.has(d)) {
      skipped++;
      continue;
    }
    try {
      if ((await runMarketMarginUpdate(d)).ready) done++;
      else failed.push(d);
    } catch {
      failed.push(d);
    }
  }
  return { done, skipped, failed };
}
