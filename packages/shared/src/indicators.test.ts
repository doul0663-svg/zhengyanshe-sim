import { describe, expect, it } from 'vitest';
import { bollinger, computeIndicators, ema, KD_BLUNT_DAYS, kd, kdBlunt, kdBluntRuns, macd, rsi, sma, type Bar } from './indicators';

const bar = (close: number, o: Partial<Bar> = {}): Bar => ({
  date: '2026-01-01',
  open: close,
  high: close,
  low: close,
  close,
  volume: 1000,
  ...o,
});

describe('sma', () => {
  it('簡單移動平均,前 n-1 筆為 null', () => {
    expect(sma([1, 2, 3, 4, 5], 3)).toEqual([null, null, 2, 3, 4]);
  });
  it('資料不足時全為 null', () => {
    expect(sma([1, 2], 5)).toEqual([null, null]);
  });
});

describe('ema', () => {
  it('以第一筆為起始值,手算 [1,2,3] 的 EMA12', () => {
    const e = ema([1, 2, 3], 12);
    const a = 2 / 13;
    const e2 = 1 + a * (2 - 1);
    const e3 = e2 + a * (3 - e2);
    expect(e[0]).toBe(1);
    expect(e[1]).toBeCloseTo(e2, 10);
    expect(e[2]).toBeCloseTo(e3, 10);
    expect(e[2]).toBeCloseTo(1.43787, 5);
  });
  it('常數序列的 EMA 等於該常數', () => {
    expect(ema([7, 7, 7, 7], 5)).toEqual([7, 7, 7, 7]);
  });
});

describe('macd', () => {
  it('常數序列:DIF、DEA、柱狀全為 0', () => {
    const m = macd(new Array(60).fill(100));
    expect(m.dif[59]).toBeCloseTo(0, 10);
    expect(m.dea[59]).toBeCloseTo(0, 10);
    expect(m.hist[59]).toBeCloseTo(0, 10);
  });
  it('資料不足 26 筆時不輸出', () => {
    const m = macd(new Array(20).fill(1));
    expect(m.dif.every((v) => v === null)).toBe(true);
  });
  it('持續上漲時 DIF > 0;柱狀 = DIF − DEA', () => {
    const closes = Array.from({ length: 80 }, (_, i) => 100 + i);
    const m = macd(closes);
    expect(m.dif[79]!).toBeGreaterThan(0);
    expect(m.hist[79]!).toBeCloseTo(m.dif[79]! - m.dea[79]!, 10);
  });
  it('DIF 從第 26 筆開始、DEA 從第 34 筆開始有值', () => {
    const m = macd(Array.from({ length: 50 }, (_, i) => 100 + (i % 5)));
    expect(m.dif[24]).toBeNull();
    expect(m.dif[25]).not.toBeNull();
    expect(m.dea[32]).toBeNull();
    expect(m.dea[33]).not.toBeNull();
  });
});

describe('kd(台灣算法)', () => {
  // 前 9 日:高 20 低 10;第 9 日收 15 → RSV 50 → K=D=50
  const base: Bar[] = Array.from({ length: 9 }, () => bar(15, { high: 20, low: 10 }));
  it('第 9 根 RSV=50 → K=D=50', () => {
    const r = kd(base);
    expect(r.k[8]).toBeCloseTo(50, 10);
    expect(r.d[8]).toBeCloseTo(50, 10);
    expect(r.k[7]).toBeNull();
  });
  it('第 10 根收在最高 → RSV=100 → K=66.667、D=55.556', () => {
    const r = kd([...base, bar(20, { high: 20, low: 10 })]);
    expect(r.k[9]).toBeCloseTo(200 / 3, 6);
    expect(r.d[9]).toBeCloseTo((2 / 3) * 50 + (1 / 3) * (200 / 3), 6);
  });
  it('九日內無波動時 RSV 視為 50,不會出現 NaN', () => {
    const r = kd(Array.from({ length: 12 }, () => bar(10)));
    expect(r.k[11]).toBeCloseTo(50, 10);
  });
});

describe('bollinger', () => {
  it('收盤 1..20:中軌 10.5、母體標準差 √33.25', () => {
    const closes = Array.from({ length: 20 }, (_, i) => i + 1);
    const b = bollinger(closes);
    const sd = Math.sqrt(33.25);
    expect(b.mid[19]).toBeCloseTo(10.5, 10);
    expect(b.upper[19]).toBeCloseTo(10.5 + 2 * sd, 8);
    expect(b.lower[19]).toBeCloseTo(10.5 - 2 * sd, 8);
    expect(b.upper[18]).toBeNull();
  });
  it('常數序列:上下軌等於中軌', () => {
    const b = bollinger(new Array(25).fill(50));
    expect(b.upper[24]).toBe(50);
    expect(b.lower[24]).toBe(50);
  });
});

describe('rsi(Wilder)', () => {
  it('只漲不跌 → 100', () => {
    expect(rsi(Array.from({ length: 30 }, (_, i) => i + 1))[20]).toBe(100);
  });
  it('只跌不漲 → 0', () => {
    expect(rsi(Array.from({ length: 30 }, (_, i) => 100 - i))[20]).toBeCloseTo(0, 10);
  });
  it('14 次漲跌各半、幅度相同 → 50', () => {
    const closes = [100];
    for (let i = 1; i <= 14; i++) closes.push(closes[i - 1]! + (i % 2 === 1 ? 1 : -1));
    expect(rsi(closes)[14]).toBeCloseTo(50, 10);
    expect(rsi(closes)[13]).toBeNull();
  });
  it('第 15 筆起用 Wilder 平滑(手算)', () => {
    const closes = [100];
    for (let i = 1; i <= 14; i++) closes.push(closes[i - 1]! + (i % 2 === 1 ? 1 : -1));
    closes.push(closes[14]! + 3); // 第 15 筆上漲 3
    // avgGain = (0.5*13 + 3)/14, avgLoss = (0.5*13 + 0)/14
    const g = (0.5 * 13 + 3) / 14;
    const l = (0.5 * 13) / 14;
    expect(rsi(closes)[15]).toBeCloseTo(100 - 100 / (1 + g / l), 8);
  });
});

describe('computeIndicators', () => {
  it('輸出長度與輸入相同,並含均量', () => {
    const bars = Array.from({ length: 70 }, (_, i) => bar(100 + i, { volume: 1000 + i }));
    const rows = computeIndicators(bars);
    expect(rows).toHaveLength(70);
    expect(rows[3]!.ma5).toBeNull();
    expect(rows[4]!.ma5).toBeCloseTo(102, 10);
    expect(rows[69]!.ma60).toBeCloseTo(100 + (10 + 69) / 2, 10);
    expect(rows[4]!.volMa5).toBeCloseTo(1002, 10);
    expect(rows[69]!.volMa20).not.toBeNull();
  });
});

describe('kdBlunt(KD 高檔/低檔鈍化)', () => {
  it('K 連續 3 日以上在 80 以上 → 高檔鈍化,並回報連續天數', () => {
    expect(kdBlunt([50, 85, 88, 90])).toEqual({ state: '高檔鈍化', days: 3 });
    expect(kdBlunt([50, 85, 88, 90, 92, 95])).toEqual({ state: '高檔鈍化', days: 5 });
  });
  it('只有 2 日 → 還不算鈍化(但天數照實回報)', () => {
    expect(kdBlunt([50, 70, 85, 90])).toEqual({ state: null, days: 2 });
  });
  it('剛好等於 80 不算在 80 以上;中間掉到 80 以下就重新計算', () => {
    expect(kdBlunt([90, 90, 80, 90, 90]).days).toBe(2);
    expect(kdBlunt([90, 90, 90, 79, 90, 90]).state).toBeNull();
  });
  it('K 連續 3 日以上在 20 以下 → 低檔鈍化', () => {
    expect(kdBlunt([60, 15, 10, 5])).toEqual({ state: '低檔鈍化', days: 3 });
  });
  it('最後一筆不在極端區、沒有資料、含空值', () => {
    expect(kdBlunt([90, 90, 90, 50])).toEqual({ state: null, days: 0 });
    expect(kdBlunt([])).toEqual({ state: null, days: 0 });
    expect(kdBlunt([null, 85, 86, 87]).days).toBe(3);
    expect(kdBlunt([85, null, 86, 87]).days).toBe(2);
  });
  it('門檻可調', () => {
    expect(kdBlunt([85, 90], 2).state).toBe('高檔鈍化');
    expect(KD_BLUNT_DAYS).toBe(3);
  });
});

describe('kdBluntRuns(整段歷史的 KD 鈍化區間)', () => {
  it('連續 3 日以上嚴格大於 80 或小於 20 才算,段內每天都在區間裡', () => {
    const ks = [50, 85, 90, 88, 60, 10, 15, 12, 11, 50];
    expect(kdBluntRuns(ks)).toEqual([
      { state: '高檔鈍化', from: 1, to: 3, days: 3 },
      { state: '低檔鈍化', from: 5, to: 8, days: 4 },
    ]);
  });
  it('不足 3 日、剛好 80 或 20、缺值都會中斷', () => {
    expect(kdBluntRuns([85, 90, 60, 85, 90, 91])).toEqual([{ state: '高檔鈍化', from: 3, to: 5, days: 3 }]);
    expect(kdBluntRuns([85, 90, 80, 85])).toEqual([]);
    expect(kdBluntRuns([85, 90, null, 88, 86])).toEqual([]);
    expect(kdBluntRuns([15, 10, 20, 5, 5, 5])).toEqual([{ state: '低檔鈍化', from: 3, to: 5, days: 3 }]);
  });
  it('延續到最後一筆時,和 kdBlunt 的結論一致', () => {
    const ks = [50, 60, 85, 90, 88, 92];
    const runs = kdBluntRuns(ks);
    expect(runs.at(-1)).toMatchObject({ state: '高檔鈍化', to: ks.length - 1, days: kdBlunt(ks).days });
  });
  it('空序列與全空值回傳空陣列', () => {
    expect(kdBluntRuns([])).toEqual([]);
    expect(kdBluntRuns([null, null, null])).toEqual([]);
  });
});
