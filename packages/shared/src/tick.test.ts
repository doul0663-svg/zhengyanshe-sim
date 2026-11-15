import { describe, expect, it } from 'vitest';
import { isValidTick, limitDownPrice, limitUpPrice, roundDownToTick, roundUpToTick, tickSize } from './tick';

describe('tickSize 升降單位', () => {
  it.each([
    [5, 0.01],
    [9.99, 0.01],
    [10, 0.05],
    [49.95, 0.05],
    [50, 0.1],
    [99.9, 0.1],
    [100, 0.5],
    [499.5, 0.5],
    [500, 1],
    [999, 1],
    [1000, 5],
    [2430, 5],
  ])('price %s → %s', (price, tick) => {
    expect(tickSize(price)).toBe(tick);
  });
});

describe('isValidTick', () => {
  it('接受符合升降單位的價格', () => {
    expect(isValidTick(2425)).toBe(true);
    expect(isValidTick(100.5)).toBe(true);
    expect(isValidTick(10.05)).toBe(true);
    expect(isValidTick(9.97)).toBe(true);
  });
  it('拒絕不符的價格', () => {
    expect(isValidTick(2421)).toBe(false);
    expect(isValidTick(100.3)).toBe(false);
    expect(isValidTick(10.03)).toBe(false);
    expect(isValidTick(0)).toBe(false);
    expect(isValidTick(-5)).toBe(false);
  });
});

describe('取整', () => {
  it('roundDown / roundUp', () => {
    expect(roundDownToTick(2684)).toBe(2680);
    expect(roundUpToTick(2196)).toBe(2200);
    expect(roundDownToTick(1015.3)).toBe(1015);
    expect(roundUpToTick(830.7)).toBe(831);
  });
});

describe('漲跌停價(對照 MIS 實測值)', () => {
  it('台積電 昨收 2440 → 漲停 2680 / 跌停 2200', () => {
    expect(limitUpPrice(2440)).toBe(2680);
    expect(limitDownPrice(2440)).toBe(2200);
  });
  it('環球晶 昨收 923 → 漲停 1015 / 跌停 831', () => {
    expect(limitUpPrice(923)).toBe(1015);
    expect(limitDownPrice(923)).toBe(831);
  });
  it('低價股', () => {
    expect(limitUpPrice(8)).toBe(8.8);
    expect(limitDownPrice(8)).toBe(7.2);
  });
  it('漲停價一定符合升降單位', () => {
    for (const p of [12.35, 48.7, 77.3, 156, 333.5, 612, 1480]) {
      expect(isValidTick(limitUpPrice(p))).toBe(true);
      expect(isValidTick(limitDownPrice(p))).toBe(true);
    }
  });
});

import { limitState } from './tick';
describe('limitState', () => {
  it('漲停價、跌停價各自判斷(含升降單位進位:昨收 117.5 → 漲停 129、跌停 106,和櫃買公布的次日漲跌停價一致)', () => {
    expect(limitState(129, 117.5)).toBe('up');
    expect(limitState(106, 117.5)).toBe('down');
    expect(limitState(120, 117.5)).toBeNull();
  });
  it('低價股與缺資料', () => {
    expect(limitState(11, 10)).toBe('up');
    expect(limitState(9, 10)).toBe('down');
    expect(limitState(null, 10)).toBeNull();
    expect(limitState(10, null)).toBeNull();
    expect(limitState(10, 0)).toBeNull();
  });
});

describe('漲跌停價不可先四捨五入(2026 11/13 沛爾生醫案例)', () => {
  it('昨收 40.95:漲停 45.00(40.95×1.1=45.045,向下取整到 0.05)、跌停 36.90', () => {
    expect(limitUpPrice(40.95)).toBe(45);
    expect(limitDownPrice(40.95)).toBe(36.9);
  });
});
