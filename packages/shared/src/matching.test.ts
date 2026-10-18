import { describe, expect, it } from 'vitest';
import { isValidTick } from './tick';
import { matchOrder, validateLimitPrice, type MatchQuote } from './matching';

const q = (over: Partial<MatchQuote> = {}): MatchQuote => ({
  price: 100,
  bestBid: 99.9,
  bestAsk: 100.1,
  limitUp: 110,
  limitDown: 90,
  ...over,
});

describe('市價單', () => {
  it('以最新成交價成交', () => {
    expect(matchOrder({ side: 'buy', type: 'market' }, q())).toBe(100);
    expect(matchOrder({ side: 'sell', type: 'market' }, q())).toBe(100);
  });
  it('z 無值:買用最佳賣價、賣用最佳買價', () => {
    expect(matchOrder({ side: 'buy', type: 'market' }, q({ price: null }))).toBe(100.1);
    expect(matchOrder({ side: 'sell', type: 'market' }, q({ price: null }))).toBe(99.9);
  });
  it('z 與五檔都無值則不成交', () => {
    expect(matchOrder({ side: 'buy', type: 'market' }, q({ price: null, bestAsk: null }))).toBeNull();
  });
});

describe('限價買單', () => {
  const buy = (limitPrice: number) => ({ side: 'buy' as const, type: 'limit' as const, limitPrice });
  it('成交價 ≤ 限價時成交,價 = min(限價, 成交價)', () => {
    expect(matchOrder(buy(101), q({ price: 100 }))).toBe(100);
    expect(matchOrder(buy(100), q({ price: 100 }))).toBe(100);
  });
  it('成交價 > 限價不成交', () => {
    expect(matchOrder(buy(99), q({ price: 100 }))).toBeNull();
  });
  it('無成交價不成交', () => {
    expect(matchOrder(buy(101), q({ price: null }))).toBeNull();
  });
  it('嚴格模式:碰到不算,需穿過', () => {
    expect(matchOrder(buy(100), q({ price: 100 }), { strict: true })).toBeNull();
    expect(matchOrder(buy(100), q({ price: 99.5 }), { strict: true })).toBe(99.5);
  });
});

describe('限價賣單', () => {
  const sell = (limitPrice: number) => ({ side: 'sell' as const, type: 'limit' as const, limitPrice });
  it('成交價 ≥ 限價時成交,價 = max(限價, 成交價)', () => {
    expect(matchOrder(sell(99), q({ price: 100 }))).toBe(100);
    expect(matchOrder(sell(100), q({ price: 100 }))).toBe(100);
  });
  it('成交價 < 限價不成交', () => {
    expect(matchOrder(sell(101), q({ price: 100 }))).toBeNull();
  });
  it('嚴格模式', () => {
    expect(matchOrder(sell(100), q({ price: 100 }), { strict: true })).toBeNull();
    expect(matchOrder(sell(100), q({ price: 100.5 }), { strict: true })).toBe(100.5);
  });
});

describe('漲跌停鎖死', () => {
  it('漲停且無委賣:買單(含市價)不成交,賣單不受影響', () => {
    const locked = q({ price: 110, bestAsk: null });
    expect(matchOrder({ side: 'buy', type: 'market' }, locked)).toBeNull();
    expect(matchOrder({ side: 'buy', type: 'limit', limitPrice: 110 }, locked)).toBeNull();
    expect(matchOrder({ side: 'sell', type: 'market' }, locked)).toBe(110);
  });
  it('漲停但仍有委賣:可成交', () => {
    expect(matchOrder({ side: 'buy', type: 'market' }, q({ price: 110, bestAsk: 110 }))).toBe(110);
  });
  it('跌停且無委買:賣單不成交', () => {
    const locked = q({ price: 90, bestBid: null });
    expect(matchOrder({ side: 'sell', type: 'market' }, locked)).toBeNull();
    expect(matchOrder({ side: 'buy', type: 'market' }, locked)).toBe(90);
  });
});

describe('validateLimitPrice', () => {
  it('合法', () => {
    expect(validateLimitPrice(100, 110, 90, isValidTick).ok).toBe(true);
  });
  it('不符升降單位', () => {
    const r = validateLimitPrice(100.3, 110, 90, isValidTick);
    expect(r.ok).toBe(false);
  });
  it('超出漲跌停', () => {
    expect(validateLimitPrice(110.5, 110, 90, isValidTick).ok).toBe(false);
    expect(validateLimitPrice(89.5, 110, 90, isValidTick).ok).toBe(false);
  });
});
