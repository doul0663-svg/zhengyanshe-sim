import { db } from './db';

/** 寫入當日每個進行中賽季帳戶的總資產(收盤估值)。可重複執行。 */
export async function writeEquitySnapshots(today: string): Promise<number> {
  const { data: accounts, error } = await db
    .from('accounts')
    .select('id, cash, seasons!inner(is_active), positions(code, quantity)')
    .eq('seasons.is_active', true);
  if (error) throw new Error(`讀取帳戶失敗: ${error.message}`);
  if (!accounts?.length) return 0;

  const codes = [...new Set(accounts.flatMap((a) => a.positions.map((p) => p.code)))];
  const prices = new Map<string, number>();
  if (codes.length > 0) {
    const { data: quotes } = await db.from('quotes_live').select('code, price, prev_close').in('code', codes);
    // 收盤後 price 為最後成交價;若完全沒有則退回昨收
    quotes?.forEach((q) => {
      const p = q.price ?? q.prev_close;
      if (p !== null) prices.set(q.code, Number(p));
    });
  }

  const rows = accounts.map((a) => {
    const marketValue = a.positions.reduce((sum, p) => sum + (prices.get(p.code) ?? 0) * Number(p.quantity), 0);
    const cash = Number(a.cash);
    return {
      account_id: a.id,
      date: today,
      cash,
      market_value: Math.round(marketValue * 100) / 100,
      total_equity: Math.round((cash + marketValue) * 100) / 100,
    };
  });
  const { error: upErr } = await db.from('equity_snapshots').upsert(rows);
  if (upErr) throw new Error(`寫入 equity_snapshots 失敗: ${upErr.message}`);
  return rows.length;
}
