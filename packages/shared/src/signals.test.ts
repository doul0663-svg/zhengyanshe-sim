import { describe, expect, it } from 'vitest';
import { computeIndicators, type Bar, type IndicatorRow } from './indicators';
import { TECH_SIGNAL_TEXTS } from './signal-texts';
import { technicalSignals, technicalSignalsAt } from './signals';

const emptyRow = (): IndicatorRow => ({
  ma5: null, ma10: null, ma20: null, ma60: null,
  dif: null, dea: null, macdHist: null,
  k: null, d: null,
  bbUpper: null, bbMid: null, bbLower: null,
  rsi14: null, volMa5: null, volMa20: null,
});
const bar = (close: number, o: Partial<Bar> = {}): Bar => ({
  date: '2026-01-02', open: close, high: close, low: close, close, volume: 1000, ...o,
});

/** 兩根 K 線 + 兩列指標,最後一天為「今日」。 */
function two(prevBar: Partial<Bar>, curBar: Partial<Bar>, prevInd: Partial<IndicatorRow>, curInd: Partial<IndicatorRow>) {
  return {
    bars: [bar(10, prevBar), bar(10, curBar)],
    ind: [{ ...emptyRow(), ...prevInd }, { ...emptyRow(), ...curInd }],
  };
}
const keys = (s: { key: string }[]) => s.map((x) => x.key);

describe('均線穿越', () => {
  it('昨收 < MA 且今收 > MA → 站上(依均線天數給強度)', () => {
    const { bars, ind } = two({ close: 9 }, { close: 11 }, { ma20: 10, ma5: 10 }, { ma20: 10, ma5: 10 });
    const s = technicalSignals(bars, ind);
    expect(keys(s)).toContain('ma_up_20');
    expect(keys(s)).toContain('ma_up_5');
    expect(s.find((x) => x.key === 'ma_up_20')).toMatchObject({ direction: '偏多', strength: 2, name: '站上 20 日均線' });
    expect(s.find((x) => x.key === 'ma_up_5')!.strength).toBe(1);
  });
  it('60 日均線穿越強度為 3', () => {
    const { bars, ind } = two({ close: 9 }, { close: 11 }, { ma60: 10 }, { ma60: 10 });
    expect(technicalSignals(bars, ind)[0]!.strength).toBe(3);
  });
  it('昨收 > MA 且今收 < MA → 跌破', () => {
    const { bars, ind } = two({ close: 11 }, { close: 9 }, { ma10: 10 }, { ma10: 10 });
    expect(technicalSignals(bars, ind)[0]).toMatchObject({ key: 'ma_down_10', direction: '偏空' });
  });
  it('一直在均線之上不觸發', () => {
    const { bars, ind } = two({ close: 11 }, { close: 12 }, { ma10: 10 }, { ma10: 10 });
    expect(technicalSignals(bars, ind)).toEqual([]);
  });
});

describe('均線排列', () => {
  it('多頭排列', () => {
    const { bars, ind } = two({}, {}, {}, { ma5: 4, ma10: 3, ma20: 2, ma60: 1 });
    expect(keys(technicalSignals(bars, ind))).toEqual(['ma_bull_align']);
  });
  it('空頭排列', () => {
    const { bars, ind } = two({}, {}, {}, { ma5: 1, ma10: 2, ma20: 3, ma60: 4 });
    expect(keys(technicalSignals(bars, ind))).toEqual(['ma_bear_align']);
  });
  it('排列不完整不觸發', () => {
    const { bars, ind } = two({}, {}, {}, { ma5: 4, ma10: 2, ma20: 3, ma60: 1 });
    expect(technicalSignals(bars, ind)).toEqual([]);
  });
});

describe('MACD', () => {
  it('黃金交叉在 0 軸上方強度 3,下方 2', () => {
    let { bars, ind } = two({}, {}, { dif: 0.5, dea: 1 }, { dif: 2, dea: 1.5 });
    expect(technicalSignals(bars, ind).find((x) => x.key === 'macd_golden')!.strength).toBe(3);
    ({ bars, ind } = two({}, {}, { dif: -2, dea: -1 }, { dif: -0.5, dea: -1.2 }));
    expect(technicalSignals(bars, ind).find((x) => x.key === 'macd_golden')!.strength).toBe(2);
  });
  it('死亡交叉', () => {
    const { bars, ind } = two({}, {}, { dif: 2, dea: 1 }, { dif: 0.5, dea: 1 });
    expect(technicalSignals(bars, ind)[0]).toMatchObject({ key: 'macd_death', direction: '偏空' });
  });
  it('柱狀體翻正 / 翻負', () => {
    let { bars, ind } = two({}, {}, { macdHist: -0.1 }, { macdHist: 0.2 });
    expect(keys(technicalSignals(bars, ind))).toEqual(['macd_hist_pos']);
    ({ bars, ind } = two({}, {}, { macdHist: 0.1 }, { macdHist: -0.2 }));
    expect(keys(technicalSignals(bars, ind))).toEqual(['macd_hist_neg']);
  });
});

describe('KD', () => {
  it('K < 20 的黃金交叉強度 3,同時為超賣', () => {
    const { bars, ind } = two({}, {}, { k: 10, d: 15 }, { k: 18, d: 16 });
    const s = technicalSignals(bars, ind);
    expect(s.find((x) => x.key === 'kd_golden')!.strength).toBe(3);
    expect(keys(s)).toContain('kd_oversold');
  });
  it('K > 80 的死亡交叉強度 3,超買為中性', () => {
    const { bars, ind } = two({}, {}, { k: 90, d: 85 }, { k: 82, d: 84 });
    const s = technicalSignals(bars, ind);
    expect(s.find((x) => x.key === 'kd_death')!.strength).toBe(3);
    expect(s.find((x) => x.key === 'kd_overbought')!.direction).toBe('中性');
  });
  it('中間區域的交叉強度 2', () => {
    const { bars, ind } = two({}, {}, { k: 40, d: 50 }, { k: 55, d: 52 });
    expect(technicalSignals(bars, ind)[0]!.strength).toBe(2);
  });
});

describe('布林與 RSI', () => {
  it('收盤高於上軌 / 低於下軌', () => {
    let { bars, ind } = two({}, { close: 12 }, {}, { bbUpper: 11, bbLower: 8, bbMid: 9.5 });
    expect(keys(technicalSignals(bars, ind))).toEqual(['bb_break_up']);
    ({ bars, ind } = two({}, { close: 7 }, {}, { bbUpper: 11, bbLower: 8, bbMid: 9.5 }));
    expect(keys(technicalSignals(bars, ind))).toEqual(['bb_break_down']);
  });
  it('RSI 超買 / 超賣為中性', () => {
    let { bars, ind } = two({}, {}, {}, { rsi14: 75 });
    expect(technicalSignals(bars, ind)[0]).toMatchObject({ key: 'rsi_overbought', direction: '中性' });
    ({ bars, ind } = two({}, {}, {}, { rsi14: 25 }));
    expect(technicalSignals(bars, ind)[0]).toMatchObject({ key: 'rsi_oversold', direction: '中性' });
  });
});

describe('量價', () => {
  it('量 > 1.5 × 前 5 日均量且收紅 → 量增價漲', () => {
    const { bars, ind } = two({}, { open: 10, close: 11, volume: 1600 }, { volMa5: 1000 }, {});
    expect(keys(technicalSignals(bars, ind))).toEqual(['vol_up_price_up']);
  });
  it('量增且收黑 → 量增價跌', () => {
    const { bars, ind } = two({}, { open: 11, close: 10, volume: 1600 }, { volMa5: 1000 }, {});
    expect(keys(technicalSignals(bars, ind))).toEqual(['vol_up_price_down']);
  });
  it('量剛好 1.5 倍不觸發', () => {
    const { bars, ind } = two({}, { open: 10, close: 11, volume: 1500 }, { volMa5: 1000 }, {});
    expect(technicalSignals(bars, ind)).toEqual([]);
  });
});

describe('布林通道收窄', () => {
  // 前 100 日大幅震盪、後 60 日幾乎不動 → 最後一天帶寬在近 120 日最窄 10%
  const mk = (): Bar[] =>
    Array.from({ length: 160 }, (_, i) => {
      const c = i < 100 ? 100 + (i % 2 === 0 ? 10 : -10) : 100 + (i % 2 === 0 ? 0.2 : -0.2);
      return bar(c, { date: `d${i}` });
    });
  it('近 120 日最窄 10% 時觸發', () => {
    const bars = mk();
    const ind = computeIndicators(bars);
    expect(keys(technicalSignalsAt(bars, ind, 159))).toContain('bb_squeeze');
  });
  it('資料不足 120 日不判斷', () => {
    const bars = mk().slice(0, 100);
    const ind = computeIndicators(bars);
    expect(keys(technicalSignalsAt(bars, ind, 99))).not.toContain('bb_squeeze');
  });
});

describe('文案規範', () => {
  it('每則文案都有說明與限制', () => {
    for (const [k, t] of Object.entries(TECH_SIGNAL_TEXTS)) {
      expect(t.explanation.length, k).toBeGreaterThan(10);
      expect(t.limitation.length, k).toBeGreaterThan(10);
    }
  });
  it('不使用指令式買賣用語', () => {
    const banned = ['買進', '賣出', '建議進場', '建議買', '建議賣', '買入', '加碼', '停損出場'];
    for (const [k, t] of Object.entries(TECH_SIGNAL_TEXTS)) {
      for (const w of banned) {
        expect(`${t.name}${t.explanation}${t.limitation}`.includes(w), `${k} 含「${w}」`).toBe(false);
      }
    }
  });
});

describe('KD 鈍化訊號', () => {
  /** n 日 K 值序列(最後一筆為今日);其餘欄位為空 */
  const withK = (ks: number[]) => ({
    bars: ks.map(() => bar(10)),
    ind: ks.map((k) => ({ ...emptyRow(), k, d: k - 5 })),
  });
  it('K 連續 3 日在 80 以上 → 高檔鈍化訊號,取代單純的超買', () => {
    const { bars, ind } = withK([60, 85, 88, 90]);
    const s = technicalSignals(bars, ind);
    const b = s.find((x) => x.key === 'kd_blunt_high')!;
    expect(b).toMatchObject({ direction: '中性', strength: 2, name: 'KD 高檔鈍化 3 日' });
    expect(b.explanation).toContain('3 日');
    expect(keys(s)).not.toContain('kd_overbought');
  });
  it('只有 2 日在 80 以上 → 仍是一般的超買,不是鈍化', () => {
    const { bars, ind } = withK([60, 70, 85, 90]);
    const k = keys(technicalSignals(bars, ind));
    expect(k).toContain('kd_overbought');
    expect(k).not.toContain('kd_blunt_high');
  });
  it('K 連續 3 日在 20 以下 → 低檔鈍化,取代超賣', () => {
    const { bars, ind } = withK([60, 15, 10, 8]);
    const k = keys(technicalSignals(bars, ind));
    expect(k).toContain('kd_blunt_low');
    expect(k).not.toContain('kd_oversold');
  });
  it('鈍化期間仍可同時出現 KD 死亡交叉等其他訊號(不互相取代)', () => {
    const ks = [85, 90, 92, 88];
    const bars = ks.map(() => bar(10));
    const ind = ks.map((k, i) => ({ ...emptyRow(), k, d: i < 3 ? k - 5 : k + 3 })); // 最後一天 K 下穿 D
    const k = keys(technicalSignals(bars, ind));
    expect(k).toContain('kd_blunt_high');
    expect(k).toContain('kd_death');
  });
});
