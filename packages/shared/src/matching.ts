import type { Side } from './fees';

export type OrderType = 'market' | 'limit';

export interface MatchOrder {
  side: Side;
  type: OrderType;
  limitPrice?: number | null;
}

export interface MatchQuote {
  /** 最新成交價 z;該快照無成交時為 null */
  price: number | null;
  bestBid: number | null;
  bestAsk: number | null;
  limitUp: number | null;
  limitDown: number | null;
}

export interface MatchOptions {
  /** 嚴格模式:價格需「穿過」限價才成交,碰到不算 */
  strict?: boolean;
}

/**
 * 回傳成交價;不成交回傳 null。純函式,只能在 worker 伺服器端呼叫以決定成交。
 */
export function matchOrder(
  order: MatchOrder,
  quote: MatchQuote,
  opts: MatchOptions = {},
): number | null {
  const { side, type } = order;
  const { price, bestBid, bestAsk, limitUp, limitDown } = quote;

  // 漲停鎖死:成交價 = 漲停價且無委賣 → 買單不成交
  if (side === 'buy' && price !== null && limitUp !== null && price === limitUp && bestAsk === null) {
    return null;
  }
  // 跌停鎖死:成交價 = 跌停價且無委買 → 賣單不成交
  if (side === 'sell' && price !== null && limitDown !== null && price === limitDown && bestBid === null) {
    return null;
  }

  if (type === 'market') {
    if (price !== null) return price;
    return side === 'buy' ? bestAsk : bestBid;
  }

  const limit = order.limitPrice;
  if (limit == null || price === null) return null;

  if (side === 'buy') {
    const hit = opts.strict ? price < limit : price <= limit;
    return hit ? Math.min(limit, price) : null;
  }
  const hit = opts.strict ? price > limit : price >= limit;
  return hit ? Math.max(limit, price) : null;
}

export type ValidateResult = { ok: true } | { ok: false; reason: string };

/** 限價單檢查:升降單位、漲跌停範圍。 */
export function validateLimitPrice(
  price: number,
  limitUp: number,
  limitDown: number,
  isValidTick: (p: number) => boolean,
): ValidateResult {
  if (!isValidTick(price)) return { ok: false, reason: '限價不符合升降單位' };
  if (price > limitUp || price < limitDown) {
    return { ok: false, reason: `限價需在跌停 ${limitDown} 與漲停 ${limitUp} 之間` };
  }
  return { ok: true };
}
