import { parseDayTrading, parseSbl, taipeiParts } from '@zys/shared';
import { db } from './db';
import { selectAll } from './db-util';
import { fetchJson } from './http';

const KEEP_DAYS = 150;

async function activeCodes(): Promise<Set<string>> {
  const rows = await selectAll<{ code: string }>((f, t) => db.from('stocks').select('code').eq('is_active', true).order('code').range(f, t));
  return new Set(rows.map((r) => r.code));
}

/** 抓指定日期(YYYY-MM-DD)的個股當沖與借券賣出(上市),只存本站有的股票。還沒公布回傳 ready=false。 */
export async function runDayTradeSblUpdate(date: string, codes?: Set<string>): Promise<{ ready: boolean; dt: number; sbl: number }> {
  const ymd = date.replaceAll('-', '');
  const have = codes ?? (await activeCodes());
  const dt = parseDayTrading(await fetchJson(`https://www.twse.com.tw/rwd/zh/dayTrading/TWTB4U?date=${ymd}&selectType=All&response=json`));
  const sbl = parseSbl(await fetchJson(`https://www.twse.com.tw/rwd/zh/marginTrading/TWT93U?date=${ymd}&response=json`));
  if (dt.date !== date || dt.rows.length === 0 || sbl.date !== date || sbl.rows.length === 0) return { ready: false, dt: 0, sbl: 0 };
  const dtRows = dt.rows.filter((r) => have.has(r.code)).map((r) => ({ code: r.code, date, shares: r.shares, buy_amount: r.buyAmount, sell_amount: r.sellAmount }));
  const sblRows = sbl.rows.filter((r) => have.has(r.code)).map((r) => ({ code: r.code, date, sell: r.sell, balance: r.balance }));
  for (let i = 0; i < dtRows.length; i += 500) {
    const { error } = await db.from('daytrade_daily').upsert(dtRows.slice(i, i + 500), { onConflict: 'code,date' });
    if (error) throw new Error(`daytrade_daily 寫入失敗: ${error.message}`);
  }
  for (let i = 0; i < sblRows.length; i += 500) {
    const { error } = await db.from('sbl_daily').upsert(sblRows.slice(i, i + 500), { onConflict: 'code,date' });
    if (error) throw new Error(`sbl_daily 寫入失敗: ${error.message}`);
  }
  const cutoff = new Date(Date.parse(`${taipeiParts().date}T00:00:00Z`) - KEEP_DAYS * 86_400_000).toISOString().slice(0, 10);
  await db.from('daytrade_daily').delete().lt('date', cutoff);
  await db.from('sbl_daily').delete().lt('date', cutoff);
  return { ready: true, dt: dtRows.length, sbl: sblRows.length };
}

/** 回補最近 days 個交易日(沿用台積電日 K 的日期),已存在的日期跳過;可中斷重跑。請求有間隔,不會打爆證交所。 */
export async function backfillDayTradeSbl(days: number): Promise<{ done: number; skipped: number; failed: string[] }> {
  const { data: bars } = await db.from('daily_bars').select('date').eq('code', '2330').order('date', { ascending: false }).limit(days);
  const dates = (bars ?? []).map((b) => b.date as string).reverse();
  const { data: ex } = await db.from('sbl_daily').select('date').eq('code', '2330').gte('date', dates[0] ?? '1970-01-01');
  const exist = new Set((ex ?? []).map((r) => r.date as string));
  const codes = await activeCodes();
  let done = 0;
  let skipped = 0;
  const failed: string[] = [];
  for (const d of dates) {
    if (exist.has(d)) {
      skipped++;
      continue;
    }
    try {
      const r = await runDayTradeSblUpdate(d, codes);
      if (r.ready) done++;
      else failed.push(d);
    } catch {
      failed.push(d);
    }
  }
  return { done, skipped, failed };
}
