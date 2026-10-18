import { describe, expect, it } from 'vitest';
import type { Bar } from './indicators';
import { computePatternStats } from './pattern-stats';

const bar = (open: number, high: number, low: number, close: number): Bar => ({ date: 'd', open, high, low, close, volume: 1000 });
const flat = () => Array.from({ length: 30 }, () => bar(100.5, 100.8, 99.2, 100)); // 實體 0.5、全距 1.6

/** 30 根前導 + 第 30 根長紅(收 103)+ 之後 9 根幾乎不動的 K 線,第 35 根收 108 */
function series(): Bar[] {
  const after = [104, 105, 106, 107, 108, 108, 108, 108, 108].map((c) => bar(c - 0.05, c + 0.02, c - 0.07, c));
  return [...flat(), bar(100, 103.2, 99.8, 103), ...after];
}

describe('computePatternStats', () => {
  it('長紅出現 1 次,之後 5 日報酬 = 108/103 − 1', () => {
    const r = computePatternStats([series()], 5);
    const long = r.patterns.find((p) => p.key === 'long_red')!;
    expect(long.n).toBe(1);
    expect(long.avgRet).toBeCloseTo((108 / 103 - 1) * 100, 3);
    expect(long.upRate).toBe(1);
    expect(long.direction).toBe('偏多');
  });
  it('基準值涵蓋所有可統計的交易日(第 30 ~ 倒數第 5 根)', () => {
    const r = computePatternStats([series()], 5);
    // 長度 40,可統計 i = 30..34 → 5 天
    expect(r.baseline.n).toBe(5);
    expect(r.stocks).toBe(1);
    expect(r.horizon).toBe(5);
  });
  it('多檔股票會合併計數', () => {
    const r = computePatternStats([series(), series()], 5);
    expect(r.patterns.find((p) => p.key === 'long_red')!.n).toBe(2);
    expect(r.baseline.n).toBe(10);
    expect(r.stocks).toBe(2);
  });
  it('資料太短的股票被略過', () => {
    const r = computePatternStats([flat().slice(0, 20), series()], 5);
    expect(r.stocks).toBe(1);
  });
  it('下跌的情況:上漲比例 0、平均報酬為負', () => {
    const down = [...flat(), bar(100, 103.2, 99.8, 103), ...[102, 101, 100, 99, 98, 98, 98, 98, 98].map((c) => bar(c + 0.05, c + 0.07, c - 0.02, c))];
    const long = computePatternStats([down], 5).patterns.find((p) => p.key === 'long_red')!;
    expect(long.upRate).toBe(0);
    expect(long.avgRet).toBeLessThan(0);
  });
  it('沒有任何資料時不出錯', () => {
    expect(computePatternStats([], 5)).toMatchObject({ stocks: 0, patterns: [], baseline: { n: 0, avgRet: 0, upRate: 0 } });
  });
});
