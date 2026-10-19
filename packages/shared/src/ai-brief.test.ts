import { describe, expect, it } from 'vitest';
import { buildIndustryBrief, buildMarketBrief, buildPeerTable, buildStockBrief, returnCorrelation, upStreak } from './ai-brief';

const closes = (n: number, start = 100, step = 1) => Array.from({ length: n }, (_, i) => ({ date: `2026-01-${String((i % 28) + 1).padStart(2, '0')}`, close: start + i * step }));
const bars = (n: number, f: (i: number) => number, vol = 1000) =>
  Array.from({ length: n }, (_, i) => ({ date: `d${String(i).padStart(3, '0')}`, open: f(i), high: f(i) + 1, low: f(i) - 1, close: f(i), volume: vol }));

describe('ai-brief', () => {
  it('大盤摘要含加權指數、期貨、PCR、法人、美股,資料不足時標示無資料', () => {
    const t = buildMarketBrief({
      index: closes(70),
      futures: [{ trade_date: '2026-10-19', session: 'day', close: 22000 }, { trade_date: '2026-10-16', session: 'day', close: 21800 }],
      pcr: [{ trade_date: '2026-10-19', pcr_volume: 1.1, pcr_oi: 0.9 }],
      inst: [{ trade_date: '2026-10-19', investor: 'foreign', net_oi: -5000 }],
      us: { spx: closes(10) },
      events: [],
    });
    expect(t).toContain('加權指數');
    expect(t).toContain('台指期近月日盤');
    expect(t).toContain('Put/Call');
    expect(t).toContain('外資淨 -5,000 口');
    expect(t).toContain('S&P 500');
    expect(t).toContain('費城半導體:無資料');
  });

  it('空資料不會丟例外', () => {
    expect(() => buildMarketBrief({ index: [], futures: [], pcr: [], inst: [], us: {}, events: [] })).not.toThrow();
    expect(buildIndustryBrief([], '24', '2026-10-19')).toContain('沒有這個產業');
  });

  it('連漲天數與報酬相關係數', () => {
    expect(upStreak(bars(10, (i) => 100 + i))).toBe(9);
    expect(upStreak(bars(10, (i) => (i === 9 ? 90 : 100 + i)))).toBe(0);
    const a = bars(80, (i) => 100 + Math.sin(i / 3) * 5 + i * 0.1);
    expect(returnCorrelation(a, a)).toBeCloseTo(1, 5);
    expect(returnCorrelation(a.slice(0, 5), a)).toBeNull();
  });

  it('同業對照表:標出本檔、同產業、相關係數與量比', () => {
    const self = { code: '2221', name: '大甲', bars: bars(80, (i) => (i >= 75 ? 100 + (i - 74) * 10 : 100), 1000) };
    const peer = { code: '2002', name: '中鋼', sameIndustry: true, bars: bars(80, (i) => 100 + Math.sin(i / 3)) };
    const t = buildPeerTable(self, [peer]);
    expect(t).toContain('大甲(2221)〔本檔〕');
    expect(t).toContain('中鋼(2002)〔同產業');
    expect(t).toContain('連漲 5 日');
  });

  it('個股摘要含價格、型態區段;籌碼缺資料時略過', () => {
    const b = bars(70, (i) => 101 + i);
    const t = buildStockBrief({ code: '2330', name: '台積電', industry: '半導體業', bars: b, ind: null, signals: [{ category: '技術面', name: '站上 20 日線', direction: '偏多' }], chip: null, fund: null });
    expect(t).toContain('台積電(2330)');
    expect(t).toContain('近 10 個交易日的 K 線型態');
    expect(t).toContain('[技術面]站上 20 日線(偏多)');
    expect(t).not.toContain('籌碼(');
  });
});
