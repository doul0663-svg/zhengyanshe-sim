import { describe, expect, it } from 'vitest';
import { alignedReturns, beta, buildRelativeSection, maxDrawdown, windowReturn } from './rel-brief';
import type { Bar } from './indicators';

const mkBars = (closes: number[]): Bar[] => closes.map((c, i) => ({ date: `2026-01-${String(i + 1).padStart(2, '0')}`, open: c, high: c, low: c, close: c, volume: 1000 }));

describe('相對大盤', () => {
  it('日報酬依共同日期對齊', () => {
    const r = alignedReturns(mkBars([100, 110, 99]), [{ date: '2026-01-01', close: 1000 }, { date: '2026-01-02', close: 1010 }, { date: '2026-01-03', close: 1000 }]);
    expect(r).toHaveLength(2);
    expect(r[0]!.s).toBeCloseTo(10, 5);
    expect(r[0]!.m).toBeCloseTo(1, 5);
  });
  it('視窗報酬與最大回檔', () => {
    expect(windowReturn([100, 105, 110], 2)).toBeCloseTo(10, 5);
    expect(windowReturn([100], 5)).toBeNull();
    expect(maxDrawdown([100, 120, 90, 110, 95])).toBeCloseTo(-25, 5);
  });
  it('Beta:個股波動是大盤兩倍', () => {
    const r = Array.from({ length: 30 }, (_, i) => ({ s: (i % 2 ? 1 : -1) * 2, m: i % 2 ? 1 : -1 }));
    const b = beta(r);
    expect(b.beta).toBeCloseTo(2, 5);
    expect(b.corr).toBeCloseTo(1, 5);
  });
  it('摘要包含抗跌比與大盤下跌日天數', () => {
    const n = 70;
    const idx = Array.from({ length: n }, (_, i) => ({ date: `2026-01-${String(i + 1).padStart(2, '0')}`, close: 1000 * (1 + 0.01 * Math.sin(i)) }));
    // 日期超過 31 的 key 不合法但只用字串比對,足以測試
    const bars: Bar[] = idx.map((r) => ({ date: r.date, open: r.close, high: r.close, low: r.close, close: r.close * 0.5 + 500, volume: 1 }));
    const t = buildRelativeSection({ code: '1', name: '測試', bars, idxBars: idx, capitalYi: 100, marketCapYi: 5000, holders: [], dayTrade: [], sbl: [], market: null });
    expect(t).toContain('抗跌比');
    expect(t).toContain('Beta');
    expect(t).toContain('實收資本額 100 億元');
  });
});
