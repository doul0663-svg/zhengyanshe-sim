import { describe, expect, it } from 'vitest';
import { dropUnfinishedBar, latestChange, parseYahooChart, rebase100, US_INDICES } from './us-index';

// 2026-10-15 09:30 EDT = 13:30 UTC = 1792070... 用 UTC 秒數:2026-10-15T13:30:00Z
const sec = (iso: string) => Math.floor(new Date(iso).getTime() / 1000);

const chart = (ts: number[], q: Record<string, (number | null)[]>, gmtoffset = -14400) => ({ chart: { result: [{ meta: { gmtoffset }, timestamp: ts, indicators: { quote: [q] } }] } });

describe('parseYahooChart', () => {
  const t1 = sec('2026-10-14T13:30:00Z');
  const t2 = sec('2026-10-15T13:30:00Z');
  const t3 = sec('2026-10-16T13:30:00Z');
  it('時間戳依交易所時區換算成美國交易日,並略過缺值的日子', () => {
    const bars = parseYahooChart(chart([t1, t2, t3], { open: [10, null, 12], high: [11, 11, 13], low: [9, 9, 11], close: [10.5, 10, 12.5] }));
    expect(bars).toEqual([
      { date: '2026-10-14', open: 10, high: 11, low: 9, close: 10.5 },
      { date: '2026-10-16', open: 12, high: 13, low: 11, close: 12.5 },
    ]);
  });
  it('時區偏移會影響日期歸屬(UTC 午夜前後)', () => {
    // 2026-10-15T01:00Z 在美東(-4)仍是 10/14 晚上 9 點
    const bars = parseYahooChart(chart([sec('2026-10-15T01:00:00Z')], { open: [1], high: [1], low: [1], close: [1] }));
    expect(bars[0]!.date).toBe('2026-10-14');
  });
  it('價格四捨五入到小數 2 位(Yahoo 回傳單精度浮點數)', () => {
    const bars = parseYahooChart(chart([sec('2026-10-16T13:30:00Z')], { open: [7659.43994140625], high: [7700.123], low: [7600.005], close: [7659.43994140625] }));
    expect(bars[0]).toMatchObject({ open: 7659.44, high: 7700.12, close: 7659.44 });
  });
  it('同一天出現兩筆時只留最後一筆(盤中即時那根),日期不重複、順序由舊到新', () => {
    const live = sec('2026-10-15T19:00:00Z'); // 美東 10/15 下午 3 點,和 t2 同一天
    const bars = parseYahooChart(chart([t1, t2, live], { open: [1, 2, 3], high: [1, 2, 3], low: [1, 2, 3], close: [1, 2, 3] }));
    expect(bars.map((b) => [b.date, b.close])).toEqual([['2026-10-14', 1], ['2026-10-15', 3]]);
  });
  it('格式不對回傳空陣列', () => {
    expect(parseYahooChart(null)).toEqual([]);
    expect(parseYahooChart({ chart: { result: null } })).toEqual([]);
    expect(parseYahooChart({ chart: { result: [{}] } })).toEqual([]);
  });
});

describe('dropUnfinishedBar', () => {
  const bars = [
    { date: '2026-10-15', open: 1, high: 1, low: 1, close: 1 },
    { date: '2026-10-16', open: 2, high: 2, low: 2, close: 2 },
  ];
  it('美東今天盤中(未過 16:05)的那根被丟掉', () => {
    // 2026-10-16 14:00 EDT = 18:00Z
    expect(dropUnfinishedBar(bars, new Date('2026-10-16T18:00:00Z')).map((b) => b.date)).toEqual(['2026-10-15']);
  });
  it('收盤後(16:05 以後)保留今天這根', () => {
    // 2026-10-16 16:10 EDT = 20:10Z
    expect(dropUnfinishedBar(bars, new Date('2026-10-16T20:10:00Z'))).toHaveLength(2);
  });
  it('台北時間隔天早上(美股早已收盤)保留', () => {
    expect(dropUnfinishedBar(bars, new Date('2026-10-16T23:00:00Z'))).toHaveLength(2);
  });
  it('冬令時間也正確(EST = UTC-5):11/2 15:30 EST = 20:30Z 尚未收盤', () => {
    const b = [{ date: '2026-11-02', open: 1, high: 1, low: 1, close: 1 }];
    expect(dropUnfinishedBar(b, new Date('2026-11-02T20:30:00Z'))).toEqual([]);
    expect(dropUnfinishedBar(b, new Date('2026-11-02T21:10:00Z'))).toHaveLength(1);
  });
});

describe('latestChange / rebase100', () => {
  it('最新收盤較前一日的漲跌', () => {
    const r = latestChange([{ close: 100 }, { close: 105 }])!;
    expect(r).toMatchObject({ close: 105, change: 5 });
    expect(r.pct).toBeCloseTo(5, 6);
    expect(latestChange([{ close: 1 }])).toBeNull();
  });
  it('起點換算成 100,缺值為 null', () => {
    const r = rebase100([null, 50, 55, 25]);
    expect(r[0]).toBeNull();
    expect(r[1]).toBe(100);
    expect(r[2]).toBeCloseTo(110, 9);
    expect(r[3]).toBeCloseTo(50, 9);
    expect(rebase100([0, 10, 20])).toEqual([null, 100, 200]);
  });
});

describe('US_INDICES', () => {
  it('四個指數代號不重複', () => {
    expect(new Set(US_INDICES.map((i) => i.symbol)).size).toBe(4);
    expect(US_INDICES.map((i) => i.key)).toEqual(['spx', 'sox', 'ixic', 'rut']);
  });
});
