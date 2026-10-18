import { describe, expect, it } from 'vitest';
import type { Bar } from './indicators';
import { regressionChannel, supportResistance, zigzag, type Pivot } from './trendlines';

/** 以收盤價序列建立 K 線(高低各離收盤 0.5,方便手算) */
const series = (closes: number[]): Bar[] =>
  closes.map((c, i) => ({ date: `d${i}`, open: c, high: c + 0.5, low: c - 0.5, close: c, volume: 1000 }));

describe('zigzag', () => {
  it('標準的低 → 高 → 低 → 高:轉折都是最高/最低點,最後一個尚未確認', () => {
    // 100 上漲到 130,回跌到 104,再漲到 125
    const closes = [100, 105, 110, 120, 130, 125, 115, 104, 108, 115, 125];
    const p = zigzag(series(closes), 0.1);
    expect(p.map((x) => [x.type, x.index, x.confirmed])).toEqual([
      ['low', 0, true],
      ['high', 4, true],
      ['low', 7, true],
      ['high', 10, false],
    ]);
    expect(p[1]!.price).toBe(130.5); // 以 K 線最高價為準
    expect(p[2]!.price).toBe(103.5); // 以 K 線最低價為準
  });

  it('門檻調大,小幅波動被過濾掉', () => {
    const closes = [100, 105, 110, 120, 130, 125, 115, 104, 108, 115, 125];
    expect(zigzag(series(closes), 0.1).length).toBe(4);
    // 20%:130 → 104 只跌 20%(以高低點計 130.5 → 103.5 = −20.7%)仍算;但 103.5 → 125.5 漲 21%
    const big = zigzag(series(closes), 0.3);
    expect(big.length).toBeLessThan(4);
  });

  it('一直上漲沒有回檔 → 只有起點低點與一個未確認的高點', () => {
    const p = zigzag(series([100, 110, 120, 130, 140]), 0.1);
    expect(p.map((x) => [x.type, x.confirmed])).toEqual([['low', true], ['high', false]]);
  });

  it('先下跌:第一個轉折是高點', () => {
    const p = zigzag(series([130, 120, 110, 100, 108, 118]), 0.1);
    expect(p[0]).toMatchObject({ type: 'high', index: 0, confirmed: true });
    expect(p[1]).toMatchObject({ type: 'low', index: 3, confirmed: true });
  });

  it('轉折點高低交替', () => {
    const closes = Array.from({ length: 120 }, (_, i) => 100 + 20 * Math.sin(i / 6));
    const p = zigzag(series(closes), 0.08);
    expect(p.length).toBeGreaterThan(4);
    for (let i = 1; i < p.length; i++) expect(p[i]!.type).not.toBe(p[i - 1]!.type);
  });

  it('資料不足或沒有走出門檻幅度 → 空陣列', () => {
    expect(zigzag(series([100]), 0.05)).toEqual([]);
    expect(zigzag(series([100, 101, 100.5, 101.5]), 0.1)).toEqual([]);
    expect(zigzag(series([100, 110]), 0)).toEqual([]);
  });
});

describe('supportResistance', () => {
  const pv = (price: number, type: 'high' | 'low', confirmed = true, index = 0): Pivot => ({ index, date: `d${index}`, price, type, confirmed });

  it('價位相近的轉折歸為同一群,碰 2 次以上才算;依收盤價分成支撐與壓力', () => {
    const pivots = [pv(100, 'low'), pv(101, 'low'), pv(150, 'high'), pv(151, 'high'), pv(152, 'high'), pv(125, 'high')];
    const lv = supportResistance(pivots, 130);
    const res = lv.filter((l) => l.kind === '壓力');
    const sup = lv.filter((l) => l.kind === '支撐');
    expect(res).toHaveLength(1);
    expect(res[0]!.touches).toBe(3);
    expect(res[0]!.price).toBeCloseTo(151, 5);
    expect(res[0]!.distancePct).toBeCloseTo((151 / 130 - 1) * 100, 5);
    expect(sup).toHaveLength(1);
    expect(sup[0]!.price).toBeCloseTo(100.5, 5);
    expect(sup[0]!.touches).toBe(2);
    // 125 只出現 1 次,不算
    expect(lv.some((l) => Math.abs(l.price - 125) < 1)).toBe(false);
  });

  it('尚未確認的轉折不納入', () => {
    const lv = supportResistance([pv(100, 'low'), pv(100.5, 'low', false)], 120);
    expect(lv).toEqual([]);
  });

  it('各取離現價最近的 maxEach 個', () => {
    const pivots = [200, 201, 160, 161, 140, 141, 120, 121].map((p) => pv(p, 'high'));
    const lv = supportResistance(pivots, 100, 0.015, 2);
    expect(lv.filter((l) => l.kind === '壓力').map((l) => Math.round(l.price))).toEqual([121, 141]);
  });

  it('容許範圍:超過 tolerance 的不併成同一群', () => {
    const lv = supportResistance([pv(100, 'low'), pv(103, 'low')], 120, 0.015);
    expect(lv).toEqual([]);
  });
});

describe('regressionChannel', () => {
  it('完全線性的價格:斜率、R² = 1、標準差 0、上下軌重合', () => {
    const bars = series(Array.from({ length: 30 }, (_, i) => 100 + 2 * i));
    const c = regressionChannel(bars, 30)!;
    expect(c.slope).toBeCloseTo(2, 10);
    expect(c.r2).toBeCloseTo(1, 10);
    expect(c.std).toBeCloseTo(0, 8);
    expect(c.mid[29]).toBeCloseTo(158, 8);
    expect(c.upper[29]).toBeCloseTo(c.lower[29]!, 6);
    expect(c.position).toBeNull();
  });

  it('只取最近 n 根;通道長度等於 n', () => {
    const bars = series([...Array.from({ length: 20 }, () => 500), ...Array.from({ length: 40 }, (_, i) => 100 + i)]);
    const c = regressionChannel(bars, 40)!;
    expect(c.startIndex).toBe(20);
    expect(c.endIndex).toBe(59);
    expect(c.mid).toHaveLength(40);
    expect(c.slope).toBeCloseTo(1, 8);
  });

  it('上下軌 = 中線 ± k × 殘差標準差;(手算:y = [1,3,2,4,3],斜率 0.6)', () => {
    // x = 0..4;x̄ = 2;ȳ = 2.6;Sxy = (−2)(−1.6) + (−1)(0.4) + 0 + (1)(1.4) + (2)(0.4) = 3.2 − 0.4 + 1.4 + 0.8 = 5.0;Sxx = 10 → 斜率 0.5
    const bars = series([1, 3, 2, 4, 3]);
    const c = regressionChannel(bars, 5, 2)!;
    expect(c.slope).toBeCloseTo(0.5, 10);
    // 截距 = 2.6 − 0.5 × 2 = 1.6;擬合值 1.6, 2.1, 2.6, 3.1, 3.6;殘差 −0.6, 0.9, −0.6, 0.9, −0.6;平方和 0.36+0.81+0.36+0.81+0.36 = 2.7
    expect(c.mid[0]).toBeCloseTo(1.6, 10);
    expect(c.mid[4]).toBeCloseTo(3.6, 10);
    expect(c.std).toBeCloseTo(Math.sqrt(2.7 / 5), 10);
    expect(c.upper[4]! - c.mid[4]!).toBeCloseTo(2 * c.std, 10);
    expect(c.mid[4]! - c.lower[4]!).toBeCloseTo(2 * c.std, 10);
    // R² = 1 − 2.7 / SStot;SStot = 2.56 + 0.16 + 0.36 + 1.96 + 0.16 = 5.2
    expect(c.r2).toBeCloseTo(1 - 2.7 / 5.2, 10);
    // 位置:最後收盤 3,下軌 3.6 − 2σ,上軌 3.6 + 2σ
    const sd = Math.sqrt(2.7 / 5);
    expect(c.position).toBeCloseTo((3 - (3.6 - 2 * sd)) / (4 * sd), 10);
  });

  it('下跌趨勢斜率為負,每日斜率百分比換算正確', () => {
    const bars = series(Array.from({ length: 20 }, (_, i) => 200 - i));
    const c = regressionChannel(bars, 20)!;
    expect(c.slope).toBeCloseTo(-1, 10);
    expect(c.slopePctPerDay).toBeCloseTo((-1 / 190.5) * 100, 8);
  });

  it('資料少於 3 根 → null;n 大於資料量時用全部資料', () => {
    expect(regressionChannel(series([1, 2]), 10)).toBeNull();
    expect(regressionChannel(series([1, 2, 3, 4]), 100)!.mid).toHaveLength(4);
  });
});
