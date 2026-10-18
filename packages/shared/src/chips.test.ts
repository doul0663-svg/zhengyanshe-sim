import { describe, expect, it } from 'vitest';
import { chipSignals, chipSummary, parseMargin, parseT86, streak, type ChipRow } from './chips';
import { CHIPS_SIGNAL_TEXTS } from './chips-texts';

const row = (i: number, o: Partial<ChipRow> = {}): ChipRow => ({
  date: `2026-01-${String(i + 1).padStart(2, '0')}`,
  foreign: 0, trust: 0, dealer: 0, margin: 1000, short: 100, ...o,
});
const keys = (s: { key: string }[]) => s.map((x) => x.key);
const closes = (rows: ChipRow[], f: (i: number) => number) => new Map(rows.map((r, i) => [r.date, f(i)]));

describe('parseT86(真實樣本:2330 2026-10-16)', () => {
  const json = {
    stat: 'OK',
    data: [
      ['2330', '台積電          ', '11,295,871', '33,342,013', '-22,046,142', '0', '0', '0', '1,791,240', '1,081,000', '710,240', '-1,035,928', '65,500', '1,077,993', '-1,012,493', '858,865', '882,300', '-23,435', '-22,371,830'],
      ['2317', '鴻海', '1,000', '2,000', '-1,000', '5,000', '1,000', '4,000', '0', '0', '0', '0', '0', '0', '0', '0', '0', '0', '3,000'],
    ],
  };
  it('外資 = 外陸資 + 外資自營商;股換算成張', () => {
    const m = parseT86(json)!;
    expect(m.get('2330')).toEqual({ foreign: -22046, trust: 710, dealer: -1036 });
    expect(m.get('2317')!.foreign).toBe(3); // (-1000 + 4000) / 1000
  });
  it('休市日或尚未公布 → null', () => {
    expect(parseT86({ stat: '很抱歉，沒有符合條件的資料!', total: 0 })).toBeNull();
    expect(parseT86(null)).toBeNull();
  });
});

describe('parseMargin(真實樣本:2330 2026-10-16)', () => {
  const json = {
    stat: 'OK',
    tables: [
      { title: '115年10月16日 信用交易統計', data: [['融資(交易單位)', '1', '2', '3', '4', '5']] },
      {
        title: '115年10月16日 融資融券彙總 (全部)',
        data: [['2330', '台積電', '1,157', '1,160', '110', '34,223', '34,110', '6,483,092', '3', '4', '0', '8', '9', '6,483,092', '2', ' ']],
      },
    ],
  };
  it('取融資與融券的今日餘額', () => {
    expect(parseMargin(json)!.get('2330')).toEqual({ margin: 34110, short: 9 });
  });
  it('找不到明細表 → null', () => {
    expect(parseMargin({ stat: 'OK', tables: [{ title: '信用交易統計', data: [] }] })).toBeNull();
    expect(parseMargin({ stat: 'x' })).toBeNull();
  });
});

describe('streak', () => {
  it('連續買超為正、賣超為負', () => {
    expect(streak([1, -2, 3, 4, 5])).toBe(3);
    expect(streak([5, 4, -1, -2])).toBe(-2);
  });
  it('0 或缺值會中斷', () => {
    expect(streak([1, 2, 0, 3])).toBe(1);
    expect(streak([1, 2, null, 3, 4])).toBe(2);
    expect(streak([])).toBe(0);
    expect(streak([0])).toBe(0);
  });
});

describe('chipSummary', () => {
  const rows = Array.from({ length: 25 }, (_, i) => row(i, { foreign: i + 1, trust: -1, dealer: 0, margin: 1000 + i * 10, short: 100 + i }));
  it('今日、近 5 日與 20 日累計、連續天數', () => {
    const s = chipSummary(rows)!;
    expect(s.foreign.today).toBe(25);
    expect(s.foreign.sum5).toBe(21 + 22 + 23 + 24 + 25);
    expect(s.foreign.sum20).toBe(Array.from({ length: 20 }, (_, i) => 6 + i).reduce((a, b) => a + b, 0));
    expect(s.foreign.streak).toBe(25);
    expect(s.trust.streak).toBe(-25);
    expect(s.dealer.streak).toBe(0);
  });
  it('融資增減與券資比', () => {
    const s = chipSummary(rows)!;
    expect(s.margin.balance).toBe(1240);
    expect(s.margin.change1).toBe(10);
    expect(s.margin.change5Pct).toBeCloseTo(((1240 - 1190) / 1190) * 100, 6);
    expect(s.short.change1).toBe(1);
    expect(s.shortRatio).toBeCloseTo((124 / 1240) * 100, 6);
  });
  it('沒有資料回傳 null;融資為 0 時券資比為 null', () => {
    expect(chipSummary([])).toBeNull();
    expect(chipSummary([row(0, { margin: 0, short: 5 })])!.shortRatio).toBeNull();
  });
});

describe('籌碼訊號', () => {
  const base = (n: number, f: (i: number) => Partial<ChipRow>) => Array.from({ length: n }, (_, i) => row(i, f(i)));
  it('外資連買 3 日 → 偏多強度 1;5 日 → 2;7 日 → 3', () => {
    for (const [days, strength] of [[3, 1], [4, 1], [5, 2], [7, 3]] as const) {
      const rows = base(10, (i) => ({ foreign: i >= 10 - days ? 100 : -100 }));
      const s = chipSignals(rows, new Map()).find((x) => x.key === 'foreign_buy_streak')!;
      expect(s, `${days} 日`).toMatchObject({ direction: '偏多', strength, category: '籌碼面' });
      expect(s.name).toBe(`外資連買 ${days} 日`);
    }
  });
  it('連買只有 2 日 → 不觸發', () => {
    const rows = base(10, (i) => ({ foreign: i >= 8 ? 100 : -100 }));
    expect(keys(chipSignals(rows, new Map()))).not.toContain('foreign_buy_streak');
  });
  it('外資連賣、投信連買、投信連賣', () => {
    const rows = base(10, (i) => ({ foreign: i >= 6 ? -50 : 50, trust: i >= 7 ? 10 : -10 }));
    const k = keys(chipSignals(rows, new Map()));
    expect(k).toContain('foreign_sell_streak');
    expect(k).toContain('trust_buy_streak');
    const rows2 = base(10, () => ({ trust: -10 }));
    expect(chipSignals(rows2, new Map()).find((x) => x.key === 'trust_sell_streak')).toMatchObject({ direction: '偏空' });
  });
  it('外資與投信同日買超 → 偏多;只有一方買超不觸發', () => {
    expect(keys(chipSignals(base(3, () => ({ foreign: 5, trust: 1 })), new Map()))).toContain('sync_buy');
    expect(keys(chipSignals(base(3, () => ({ foreign: 5, trust: -1 })), new Map()))).not.toContain('sync_buy');
  });
  it('融資增 > 5% 且 5 日股價跌 > 3% → 偏空', () => {
    const rows = base(8, (i) => ({ margin: 1000 + i * 20 })); // 近 5 日:1060 → 1140 ≈ +7.5%
    const px = closes(rows, (i) => 100 - i * 1); // 5 日跌:(94-99)/99?  i=2→98,i=7→93
    const s = chipSignals(rows, px).find((x) => x.key === 'margin_up_price_down')!;
    expect(s).toMatchObject({ direction: '偏空', strength: 2 });
  });
  it('融資增但股價沒跌夠、或融資增不到 5% → 不觸發', () => {
    const rows = base(8, (i) => ({ margin: 1000 + i * 20 }));
    expect(keys(chipSignals(rows, closes(rows, (i) => 100 - i * 0.2)))).not.toContain('margin_up_price_down');
    const rows2 = base(8, (i) => ({ margin: 1000 + i * 5 }));
    expect(keys(chipSignals(rows2, closes(rows2, (i) => 100 - i)))).not.toContain('margin_up_price_down');
  });
  it('券資比 > 30% → 中性;剛好 30% 不觸發;融資為 0 不觸發', () => {
    expect(chipSignals([row(0, { margin: 1000, short: 301 })], new Map()).find((x) => x.key === 'short_ratio_high')).toMatchObject({ direction: '中性' });
    expect(keys(chipSignals([row(0, { margin: 1000, short: 300 })], new Map()))).not.toContain('short_ratio_high');
    expect(keys(chipSignals([row(0, { margin: 0, short: 50 })], new Map()))).not.toContain('short_ratio_high');
  });
  it('沒有資料回傳空陣列', () => {
    expect(chipSignals([], new Map())).toEqual([]);
  });
});

describe('文案規範', () => {
  it('每則都有說明與限制,且不使用指令式買賣用語', () => {
    for (const [k, t] of Object.entries(CHIPS_SIGNAL_TEXTS)) {
      expect(t.explanation.length, k).toBeGreaterThan(10);
      expect(t.limitation.length, k).toBeGreaterThan(10);
      for (const w of ['買進', '賣出', '建議進場', '建議買', '建議賣', '加碼']) {
        expect(`${t.name}${t.explanation}${t.limitation}`.includes(w), `${k} 含「${w}」`).toBe(false);
      }
    }
  });
});
