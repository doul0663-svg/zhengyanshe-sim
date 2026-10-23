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

import { buildGlobalSection } from './rel-brief';
describe('國際與總體背景', () => {
  it('列出美股、匯率、基差,並附來源', () => {
    const t = buildGlobalSection({
      us: [{ name: '費城半導體', rows: [{ date: '2026-10-21', close: 100 }, { date: '2026-10-22', close: 97 }] }],
      fx: [{ date: '2026-10-21', close: 32.4 }, { date: '2026-10-22', close: 32.58 }],
      basis: { date: '2026-10-22', fut: 46272, spot: 46041 },
      macro: [{ title: '美國 CPI 年增率', date: '2026-10-14', actual: '3.1', previous: '3.0', unit: '%' }],
    });
    expect(t).toContain('費城半導體 −3.00%');
    expect(t).toContain('新台幣貶值');
    expect(t).toContain('基差 +231 點');
    expect(t).toContain('來源');
    expect(buildGlobalSection({ us: [], fx: [], basis: null, macro: [] })).toBe('');
  });
});
