import { describe, expect, it } from 'vitest';
import { alignIndexClose, parseIndexHist, periodCompare, relativeLine } from './compare';

describe('parseIndexHist', () => {
  const json = {
    stat: 'OK',
    data: [
      ['115/10/01', '47,961.98', '48,353.49', '47,893.42', '48,353.49'],
      ['115/10/02', '48,390.65', '48,491.62', '48,205.81', '48,475.74'],
      ['壞日期', '1', '2', '3', '4'],
      ['115/10/05', '', '1', '1', '1'],
    ],
  };
  it('解析民國日期與千分位數字,略過壞列', () => {
    const r = parseIndexHist(json);
    expect(r).toHaveLength(2);
    expect(r[0]).toEqual({ date: '2026-10-01', open: 47961.98, high: 48353.49, low: 47893.42, close: 48353.49 });
    expect(r[1]!.close).toBe(48475.74);
  });
  it('stat 不是 OK 或格式不對回傳空陣列', () => {
    expect(parseIndexHist({ stat: '很抱歉,沒有符合條件的資料!' })).toEqual([]);
    expect(parseIndexHist(null)).toEqual([]);
    expect(parseIndexHist({ stat: 'OK' })).toEqual([]);
  });
});

describe('alignIndexClose', () => {
  it('依個股日期對齊,大盤缺的日子是 null', () => {
    expect(alignIndexClose(['2026-10-01', '2026-10-02', '2026-10-03'], [{ date: '2026-10-01', close: 10 }, { date: '2026-10-03', close: 12 }])).toEqual([10, null, 12]);
  });
});

describe('relativeLine', () => {
  it('起點換算成 100;個股漲得比大盤多就往上', () => {
    // 個股 100→110(+10%),大盤 1000→1050(+5%) => 比值 1.1/1.05
    const r = relativeLine([100, 110], [1000, 1050]);
    expect(r[0]).toBe(100);
    expect(r[1]).toBeCloseTo((110 / 1050) / (100 / 1000) * 100, 6);
    expect(r[1]!).toBeGreaterThan(100);
  });
  it('個股和大盤同步漲跌時維持 100', () => {
    for (const v of relativeLine([50, 55, 60], [100, 110, 120])) expect(v).toBeCloseTo(100, 6);
  });
  it('起點是「兩邊都有資料的第一天」;缺值的日子是 null', () => {
    const r = relativeLine([null, 100, 90, 120], [1000, 1000, null, 1000]);
    expect(r).toEqual([null, 100, null, 120]);
  });
  it('收盤價為 0 或負數視為缺值,不會除以零', () => {
    expect(relativeLine([0, 10], [100, 100])).toEqual([null, 100]);
  });
});

describe('periodCompare', () => {
  const stock = [100, 102, 104, 110];
  const index = [1000, 1010, 1020, 1030];
  it('最近 n 日個股與大盤漲跌幅與差距', () => {
    const r = periodCompare(stock, index, 3)!;
    expect(r.stockPct).toBeCloseTo(10, 6);
    expect(r.indexPct).toBeCloseTo(3, 6);
    expect(r.diff).toBeCloseTo(7, 6);
    expect(r.days).toBe(3);
  });
  it('資料不足或缺值回傳 null', () => {
    expect(periodCompare(stock, index, 4)).toBeNull();
    expect(periodCompare(stock, [1000, 1010, null, 1030], 1)).toBeNull();
    expect(periodCompare(stock, index, 0)).toBeNull();
  });
});
