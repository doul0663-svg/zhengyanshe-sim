import {
  calcFee,
  calcTax,
  isValidTick,
  matchOrder,
  validateLimitPrice,
  type ParsedQuote,
} from '@zys/shared';
import { db } from './db';

interface PendingOrder {
  id: string;
  code: string;
  side: 'buy' | 'sell';
  type: 'market' | 'limit';
  limit_price: number | null;
  quantity: number;
  accounts: { seasons: { strict_matching: boolean } | null } | null;
  stocks: { is_etf: boolean } | null;
}

/** 撮合所有未成交委託。成交判定只在這裡(伺服器端)進行,前端無法自行成交。 */
export async function matchPendingOrders(quotes: Map<string, ParsedQuote>, today: string): Promise<number> {
  const { data, error } = await db
    .from('orders')
    .select(
      'id, code, side, type, limit_price, quantity, created_at, accounts(seasons(strict_matching)), stocks(is_etf)',
    )
    .eq('status', 'pending')
    .order('created_at', { ascending: true });
  if (error) throw new Error(`讀取委託失敗: ${error.message}`);

  let filled = 0;
  for (const o of (data ?? []) as unknown as PendingOrder[]) {
    const q = quotes.get(o.code);
    if (!q) continue;
    // 報價日期必須是今天,避免用前一交易日的收盤價撮合
    if (q.quoteDate !== today.replaceAll('-', '')) continue;

    // 限價單在撮合時再驗一次升降單位與漲跌停範圍
    if (o.type === 'limit' && o.limit_price !== null && q.limitUp !== null && q.limitDown !== null) {
      const v = validateLimitPrice(o.limit_price, q.limitUp, q.limitDown, isValidTick);
      if (!v.ok) {
        await db.from('orders').update({ status: 'rejected', reject_reason: v.reason }).eq('id', o.id);
        continue;
      }
    }

    const price = matchOrder(
      { side: o.side, type: o.type, limitPrice: o.limit_price },
      {
        price: q.price,
        bestBid: q.bidPrices[0] ?? null,
        bestAsk: q.askPrices[0] ?? null,
        limitUp: q.limitUp,
        limitDown: q.limitDown,
      },
      { strict: o.accounts?.seasons?.strict_matching ?? false },
    );
    if (price === null) continue;

    const fee = calcFee(price, o.quantity);
    const tax = calcTax(o.side, price, o.quantity, o.stocks?.is_etf ?? false);
    const { data: res, error: rpcErr } = await db.rpc('fill_order', {
      p_order: o.id,
      p_fill_price: price,
      p_fee: fee,
      p_tax: tax,
    });
    if (rpcErr) {
      console.error(`[撮合] 委託 ${o.id} 成交處理失敗:`, rpcErr.message);
      continue;
    }
    if (res === 'filled') {
      filled++;
      console.log(`[成交] ${o.side === 'buy' ? '買' : '賣'} ${o.code} ${o.quantity} 股 @ ${price} 手續費 ${fee} 稅 ${tax}`);
    }
  }
  return filled;
}

/**
 * 收盤後把當日仍未成交的委託標記為失效。
 * 只處理收盤前建立的委託;收盤後才送出的委託要保留到下一個交易日開盤。
 */
export async function expirePendingOrders(today: string): Promise<number> {
  const cutoff = `${today}T13:31:00+08:00`;
  const { data, error } = await db
    .from('orders')
    .update({ status: 'expired' })
    .eq('status', 'pending')
    .lt('created_at', cutoff)
    .select('id');
  if (error) throw new Error(`標記委託失效失敗: ${error.message}`);
  return data?.length ?? 0;
}
