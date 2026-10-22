import { describe, expect, it } from 'vitest';
import type { Bar } from './indicators';
import { atr, buildTradeBrief, clusterZones, type TradeIndRow } from './trade-brief';

const bars = (n: number, f: (i: number) => number): Bar[] =>
  Array.from({ length: n }, (_, i) => {
    const c = f(i);
    return { date: `2026-${String(1 + Math.floor(i / 28)).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`, open: c - 0.5, high: c + 1, low: c - 1, close: c, volume: 1000 + i };
  });
const ind = (b: Bar[]): TradeIndRow[] =>
  b.map((x) => ({ date: x.date, ma5: x.close - 1, ma10: x.close - 2, ma20: x.close - 3, ma60: x.close - 5, dif: 1, dea: 0.5, macd_hist: 0.5, k: 60, d: 50, rsi14: 55, bb_upper: x.close + 4, bb_mid: x.close - 3, bb_lower: x.close - 10 }));

describe('trade-brief', () => {
  it('ATR:固定波幅時等於波幅', () => {
    const b = bars(30, () => 100); // 高低差固定 2
    expect(atr(b)).toBeCloseTo(2, 5);
    expect(atr(bars(5, () => 100))).toBeNull();
  });

  it('匯聚區:價位相近的合併,來源去重', () => {
    const z = clusterZones([
      { price: 100, source: 'MA20' },
      { price: 100.8, source: '布林下軌' },
      { price: 101, source: '支撐位' },
      { price: 120, source: 'MA60' },
    ]);
    expect(z).toHaveLength(2);
    expect(z[0]!.sources).toEqual(['MA20', '布林下軌', '支撐位']);
    expect(z[0]!.low).toBe(100);
    expect(z[1]!.sources).toEqual(['MA60']);
  });

  it('簡報包含各指標、匯聚區與停損參考;資料不足時不丟例外', () => {
    const b = bars(90, (i) => 100 + Math.sin(i / 6) * 8 + i * 0.1);
    const t = buildTradeBrief({ code: '2308', name: '台達電', bars: b, ind: ind(b), extraLines: ['籌碼:測試'] });
    for (const k of ['均線:', '布林通道', 'KD:', 'MACD', 'RSI(14)', 'ATR(14', '匯聚區', '現價下方', '現價上方', '停損距離參考', '籌碼:測試']) expect(t).toContain(k);
    expect(buildTradeBrief({ code: 'x', name: 'x', bars: bars(10, () => 100), ind: [] })).toContain('資料不足');
  });
});
