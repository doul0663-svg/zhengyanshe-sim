import { describe, expect, it } from 'vitest';
import { calcFee, calcTax, settlementAmount } from './fees';

describe('手續費', () => {
  it('一般金額:100 元 ×1000 股 = 100000 ×0.1425% = 142.5 → 143(四捨五入)', () => {
    expect(calcFee(100, 1000)).toBe(143);
  });
  it('低於最低手續費 NT$20', () => {
    expect(calcFee(10, 100)).toBe(20); // 1.4 → 20
  });
  it('剛好跨過最低門檻', () => {
    // 20 / 0.001425 ≈ 14035 元以上才超過 20
    expect(calcFee(14100, 1)).toBe(20); // 20.09 → 20
    expect(calcFee(15000, 1)).toBe(21); // 21.375 → 21
  });
});

describe('證交稅', () => {
  it('買進不收', () => {
    expect(calcTax('buy', 100, 1000, false)).toBe(0);
  });
  it('賣出股票 0.3%', () => {
    expect(calcTax('sell', 100, 1000, false)).toBe(300);
  });
  it('賣出 ETF 0.1%', () => {
    expect(calcTax('sell', 100, 1000, true)).toBe(100);
  });
});

describe('settlementAmount', () => {
  it('買進:成交金額 + 手續費', () => {
    const r = settlementAmount('buy', 100, 1000, false);
    expect(r).toEqual({ gross: 100000, fee: 143, tax: 0, net: 100143 });
  });
  it('賣出:成交金額 − 手續費 − 證交稅', () => {
    const r = settlementAmount('sell', 100, 1000, false);
    expect(r).toEqual({ gross: 100000, fee: 143, tax: 300, net: 99557 });
  });
});
