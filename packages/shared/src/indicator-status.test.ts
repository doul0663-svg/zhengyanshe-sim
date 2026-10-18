import { describe, expect, it } from 'vitest';
import { indicatorStatuses, summarizeStatuses } from './indicator-status';
import type { Bar, IndicatorRow } from './indicators';

const row = (o: Partial<IndicatorRow> = {}): IndicatorRow => ({
  ma5: null, ma10: null, ma20: null, ma60: null,
  dif: null, dea: null, macdHist: null, k: null, d: null,
  bbUpper: null, bbMid: null, bbLower: null, rsi14: null, volMa5: null, volMa20: null,
  ...o,
});
const bar = (o: Partial<Bar> = {}): Bar => ({ date: 'd', open: 10, high: 10, low: 10, close: 10, volume: 1000, ...o });

/** 以前一日(prev)與今日(cur)建立輸入,回傳 key → direction */
function run(prevBar: Partial<Bar>, curBar: Partial<Bar>, prev: Partial<IndicatorRow>, cur: Partial<IndicatorRow>) {
  const s = indicatorStatuses([bar(prevBar), bar(curBar)], [row(prev), row(cur)]);
  return Object.fromEntries(s.map((x) => [x.key, x.direction]));
}

describe('均線', () => {
  it('多頭排列且收盤在均線之上 → 偏多', () => {
    expect(run({}, { close: 20 }, {}, { ma5: 18, ma10: 16, ma20: 14, ma60: 12 }).ma).toBe('偏多');
  });
  it('空頭排列且收盤在均線之下 → 偏空', () => {
    expect(run({}, { close: 5 }, {}, { ma5: 8, ma10: 10, ma20: 12, ma60: 14 }).ma).toBe('偏空');
  });
  it('收盤站上全部 4 條均線(即使未排列)→ 偏多;跌破全部 → 偏空', () => {
    expect(run({}, { close: 20 }, {}, { ma5: 11, ma10: 15, ma20: 12, ma60: 14 }).ma).toBe('偏多');
    expect(run({}, { close: 5 }, {}, { ma5: 11, ma10: 15, ma20: 12, ma60: 14 }).ma).toBe('偏空');
  });
  it('收盤夾在均線中間 → 中性', () => {
    expect(run({}, { close: 13 }, {}, { ma5: 11, ma10: 15, ma20: 12, ma60: 14 }).ma).toBe('中性');
  });
});

describe('MACD', () => {
  it('DIF > DEA → 偏多;DIF < DEA → 偏空', () => {
    expect(run({}, {}, {}, { dif: 1, dea: 0.5, macdHist: 0.5 }).macd).toBe('偏多');
    expect(run({}, {}, {}, { dif: -1, dea: -0.5, macdHist: -0.5 }).macd).toBe('偏空');
  });
});

describe('KD', () => {
  it('K > D → 偏多;K < D → 偏空', () => {
    expect(run({}, {}, {}, { k: 60, d: 50 }).kd).toBe('偏多');
    expect(run({}, {}, {}, { k: 40, d: 50 }).kd).toBe('偏空');
  });
  it('極端區(K>80 或 K<20)不給方向,標為中性', () => {
    expect(run({}, {}, {}, { k: 90, d: 80 }).kd).toBe('中性');
    expect(run({}, {}, {}, { k: 10, d: 20 }).kd).toBe('中性');
  });
});

describe('RSI', () => {
  it.each([
    [75, '中性'],
    [60, '偏多'],
    [50, '偏多'],
    [45, '偏空'],
    [25, '中性'],
  ])('RSI %s → %s', (v, d) => {
    expect(run({}, {}, {}, { rsi14: v }).rsi).toBe(d);
  });
});

describe('布林通道', () => {
  const bb = { bbUpper: 12, bbMid: 10, bbLower: 8 };
  it('中軌之上偏多、之下偏空、突破上軌偏多、跌破下軌偏空', () => {
    expect(run({}, { close: 11 }, {}, bb).bb).toBe('偏多');
    expect(run({}, { close: 9 }, {}, bb).bb).toBe('偏空');
    expect(run({}, { close: 13 }, {}, bb).bb).toBe('偏多');
    expect(run({}, { close: 7 }, {}, bb).bb).toBe('偏空');
    expect(run({}, { close: 10 }, {}, bb).bb).toBe('中性');
  });
});

describe('量價', () => {
  it('上漲且量大於前 5 日均量 → 偏多', () => {
    expect(run({ close: 10 }, { close: 11, volume: 2000 }, { volMa5: 1000 }, {}).volume).toBe('偏多');
  });
  it('下跌且量大 → 偏空', () => {
    expect(run({ close: 10 }, { close: 9, volume: 2000 }, { volMa5: 1000 }, {}).volume).toBe('偏空');
  });
  it('量縮不論漲跌 → 中性', () => {
    expect(run({ close: 10 }, { close: 11, volume: 500 }, { volMa5: 1000 }, {}).volume).toBe('中性');
    expect(run({ close: 10 }, { close: 9, volume: 500 }, { volMa5: 1000 }, {}).volume).toBe('中性');
  });
});

describe('資料不足與彙總', () => {
  it('指標都沒有值時不輸出', () => {
    expect(indicatorStatuses([bar(), bar()], [row(), row()])).toEqual([]);
    expect(indicatorStatuses([bar()], [row()])).toEqual([]);
  });
  it('綜合傾向:多方多出 2 項以上為偏多,否則分歧', () => {
    const mk = (dirs: ('偏多' | '偏空' | '中性')[]) =>
      dirs.map((direction, i) => ({ key: 'ma' as const, name: String(i), direction, reading: '', explanation: '', limitation: '' }));
    expect(summarizeStatuses(mk(['偏多', '偏多', '偏多', '偏空', '中性', '中性']))).toMatchObject({ bull: 3, bear: 1, neutral: 2, overall: '偏多' });
    expect(summarizeStatuses(mk(['偏空', '偏空', '偏空', '偏多', '中性', '中性'])).overall).toBe('偏空');
    expect(summarizeStatuses(mk(['偏多', '偏多', '偏空', '偏空', '中性', '中性'])).overall).toBe('訊號分歧');
    expect(summarizeStatuses(mk(['偏多', '偏多', '偏空'])).overall).toBe('訊號分歧');
  });
  it('所有文案不含指令式買賣用語', () => {
    const cur = row({ ma5: 18, ma10: 16, ma20: 14, ma60: 12, dif: 1, dea: 0.5, macdHist: 0.5, k: 90, d: 80, rsi14: 75, bbUpper: 12, bbMid: 10, bbLower: 8, volMa5: 100 });
    const text = indicatorStatuses([bar({ close: 10 }), bar({ close: 20, volume: 5000 })], [row({ volMa5: 100 }), cur])
      .map((s) => s.reading + s.explanation + s.limitation)
      .join('');
    for (const w of ['買進', '賣出', '建議進場', '建議買', '建議賣', '加碼']) expect(text.includes(w), w).toBe(false);
  });
});

describe('KD 狀態:鈍化', () => {
  const mk = (ks: number[]) => {
    const bars = ks.map(() => bar());
    const ind = ks.map((k) => row({ k, d: k - 5 }));
    return indicatorStatuses(bars, ind).find((x) => x.key === 'kd')!;
  };
  it('連續 3 日在 80 以上 → 讀數標示高檔鈍化天數,方向中性,說明提到失去判斷高點的功能', () => {
    const s = mk([60, 85, 88, 90]);
    expect(s.reading).toContain('高檔鈍化 3 日');
    expect(s.direction).toBe('中性');
    expect(s.explanation).toContain('高檔鈍化');
    expect(s.explanation).toContain('失去判斷高點的功能');
  });
  it('低檔鈍化', () => {
    const s = mk([60, 15, 10, 8]);
    expect(s.reading).toContain('低檔鈍化 3 日');
    expect(s.explanation).toContain('失去判斷低點的功能');
  });
  it('沒有鈍化時維持原本的超買區說明', () => {
    expect(mk([60, 70, 85, 90]).reading).toContain('超買區');
  });
});
