import { describe, expect, it } from 'vitest';
import { sma, type Bar } from './indicators';
import { PATTERN_TEXTS } from './pattern-texts';
import { CANDLE_SETTINGS, detectPatterns, detectPatternsAt, latestPatternSignals, trendBefore } from './patterns';

const bar = (open: number, high: number, low: number, close: number, date = 'd'): Bar => ({ date, open, high, low, close, volume: 1000 });

/**
 * 30 根前導 K 線。每根:實體 0.5、上影 0.3、下影 0.8、全距 1.6。
 * 所以對後面的 K 線而言(TA-Lib 尺度,前 10 根平均):
 *   平均實體 = 0.5(長 > 0.5;很長 > 1.5;短 < 0.5)
 *   平均全距 = 1.6(十字:實體 ≤ 0.16;極短影線 < 0.16)
 *   平均影線 = (0.3 + 0.8) / 2 = 0.55
 * 'down' 每天跌 1.5(黑 K)、'up' 每天漲 1.5(紅 K)、'flat' 固定在 100(黑 K,實體 0.5)
 */
function pfx(kind: 'down' | 'up' | 'flat'): Bar[] {
  return Array.from({ length: 30 }, (_, i) => {
    if (kind === 'down') {
      const c = 130 - i * 1.5;
      return bar(c + 0.5, c + 0.8, c - 0.8, c, `p${i}`);
    }
    if (kind === 'up') {
      const c = 60 + i * 1.5;
      return bar(c - 0.5, c + 0.3, c - 1.3, c, `p${i}`);
    }
    return bar(100.5, 100.8, 99.2, 100, `p${i}`);
  });
}
const last = (bars: Bar[]) => detectPatternsAt(bars, bars.length - 1);
const keys = (bars: Bar[]) => last(bars).map((s) => s.key);

describe('TA-Lib 預設尺度(ta_global.c)', () => {
  it('與 TA-Lib 的預設值一致', () => {
    expect(CANDLE_SETTINGS.bodyLong).toEqual({ kind: 'body', period: 10, factor: 1.0 });
    expect(CANDLE_SETTINGS.bodyVeryLong.factor).toBe(3.0);
    expect(CANDLE_SETTINGS.bodyShort).toEqual({ kind: 'body', period: 10, factor: 1.0 });
    expect(CANDLE_SETTINGS.bodyDoji).toEqual({ kind: 'highLow', period: 10, factor: 0.1 });
    expect(CANDLE_SETTINGS.shadowLong).toEqual({ kind: 'body', period: 0, factor: 1.0 });
    expect(CANDLE_SETTINGS.shadowShort).toEqual({ kind: 'shadows', period: 10, factor: 1.0 });
    expect(CANDLE_SETTINGS.shadowVeryShort).toEqual({ kind: 'highLow', period: 10, factor: 0.1 });
  });
});

describe('趨勢判定(以前一日為準)', () => {
  const ma = (b: Bar[]) => sma(b.map((x) => x.close), 20);
  it('連續下跌 → 下跌;連續上漲 → 上漲;持平 → 盤整', () => {
    const d = [...pfx('down'), bar(86, 86.3, 85.9, 86)];
    const u = [...pfx('up'), bar(104, 104.3, 103.9, 104)];
    const f = [...pfx('flat'), bar(100, 100.3, 99.9, 100)];
    expect(trendBefore(d, ma(d), d.length - 1)).toBe('下跌');
    expect(trendBefore(u, ma(u), u.length - 1)).toBe('上漲');
    expect(trendBefore(f, ma(f), f.length - 1)).toBe('盤整');
  });
  it('資料不足 20 日時為盤整', () => {
    const b = pfx('down').slice(0, 10);
    expect(trendBefore(b, sma(b.map((x) => x.close), 20), 9)).toBe('盤整');
  });
});

describe('錘子線 / 上吊線(同形狀,以趨勢區分)', () => {
  it('下跌之後 → 錘子線(偏多)', () => {
    const s = last([...pfx('down'), bar(86.0, 86.2, 84.0, 86.2)]);
    expect(s.find((x) => x.key === 'hammer')).toMatchObject({ direction: '偏多', category: '型態', name: '錘子線' });
    expect(s.find((x) => x.key === 'hammer')!.basis).toContain('CDLHAMMER');
  });
  it('上漲之後 → 上吊線(偏空),不是錘子線', () => {
    const k = keys([...pfx('up'), bar(103.6, 103.8, 101.6, 103.8)]);
    expect(k).toContain('hanging_man');
    expect(k).not.toContain('hammer');
  });
  it('盤整中的長下影線兩者都不算', () => {
    const k = keys([...pfx('flat'), bar(100, 100.2, 98, 100.2)]);
    expect(k).not.toContain('hammer');
    expect(k).not.toContain('hanging_man');
  });
  it('實體不夠小(≥ 前 10 根平均實體 0.5)→ 不算', () => {
    expect(keys([...pfx('down'), bar(86.0, 86.5, 83.9, 86.5)])).not.toContain('hammer');
  });
  it('下影線沒有長過實體 → 不算', () => {
    expect(keys([...pfx('down'), bar(86.0, 86.4, 85.9, 86.4)])).not.toContain('hammer');
  });
  it('上影線太長(≥ 平均全距的 10% = 0.16)→ 不算', () => {
    expect(keys([...pfx('down'), bar(86.0, 86.5, 84.0, 86.2)])).not.toContain('hammer');
  });
});

describe('倒錘線 / 流星線(形狀 + 跳空 + 趨勢)', () => {
  it('下跌之後、實體整體跳空低於前一根 → 倒錘線(偏多)', () => {
    expect(last([...pfx('down'), bar(85.8, 88.0, 85.8, 86.0)]).find((x) => x.key === 'inverted_hammer')).toMatchObject({ direction: '偏多' });
  });
  it('上漲之後、實體整體跳空高於前一根 → 流星線(偏空)', () => {
    expect(last([...pfx('up'), bar(104.0, 106.0, 103.8, 103.8)]).find((x) => x.key === 'shooting_star')).toMatchObject({ direction: '偏空' });
  });
  it('沒有跳空 → 都不算(TA-Lib 要求跳空)', () => {
    expect(keys([...pfx('down'), bar(86.6, 88.8, 86.6, 86.8)])).not.toContain('inverted_hammer');
    expect(keys([...pfx('up'), bar(103.2, 105.2, 103.0, 103.0)])).not.toContain('shooting_star');
  });
  it('趨勢不對 → 不算', () => {
    expect(keys([...pfx('up'), bar(103.0, 105.2, 103.0, 103.2)])).not.toContain('inverted_hammer');
  });
});

describe('十字線', () => {
  it('實體 ≤ 前 10 根平均全距的 10%:盤整強度 1、趨勢中強度 2,方向中性', () => {
    const flat = last([...pfx('flat'), bar(100, 101, 99, 100.1)]).find((x) => x.key === 'doji')!;
    const down = last([...pfx('down'), bar(86, 87, 85, 86.05)]).find((x) => x.key === 'doji')!;
    expect(flat).toMatchObject({ direction: '中性', strength: 1 });
    expect(down.strength).toBe(2);
  });
  it('實體 0.2 超過門檻 0.16 → 不算十字', () => {
    expect(keys([...pfx('flat'), bar(100, 101, 99, 100.2)])).not.toContain('doji');
  });
  it('全距為 0(一字 K)不會誤判', () => {
    expect(keys([...pfx('flat'), bar(100, 100, 100, 100)])).toEqual([]);
  });
});

describe('長紅 / 長黑(TA-Lib CDLLONGLINE:長實體 + 短影線)', () => {
  it('實體 3 > 平均 0.5 的 3 倍(1.5),影線短 → 長紅,強度 3', () => {
    expect(last([...pfx('flat'), bar(100, 103.2, 99.8, 103)]).find((x) => x.key === 'long_red')).toMatchObject({ direction: '偏多', strength: 3 });
  });
  it('實體 0.8:大於平均 0.5、但不到 3 倍 → 長紅,強度 2', () => {
    expect(last([...pfx('flat'), bar(100, 100.9, 99.9, 100.8)]).find((x) => x.key === 'long_red')!.strength).toBe(2);
  });
  it('實體 0.4(不大於平均)→ 不算', () => {
    expect(keys([...pfx('flat'), bar(100, 100.5, 99.9, 100.4)])).not.toContain('long_red');
  });
  it('上影線太長(3.0 > 平均影線 0.55)→ 不算', () => {
    expect(keys([...pfx('flat'), bar(100, 106, 99.8, 103)])).not.toContain('long_red');
  });
  it('長黑', () => {
    expect(last([...pfx('flat'), bar(100, 100.2, 96.8, 97)]).find((x) => x.key === 'long_black')).toMatchObject({ direction: '偏空', strength: 3 });
  });
});

describe('吞噬(TA-Lib CDLENGULFING 的比較方式)', () => {
  it('多頭吞噬:盤整強度 2、下跌之後強度 3', () => {
    const flat = last([...pfx('flat'), bar(100, 100.2, 98.3, 98.5), bar(98.0, 100.4, 97.9, 100.2)]);
    expect(flat.find((x) => x.key === 'bull_engulf')).toMatchObject({ direction: '偏多', strength: 2 });
    const down = last([...pfx('down'), bar(88, 88.1, 85.9, 86), bar(85.5, 88.7, 85.4, 88.5)]);
    expect(down.find((x) => x.key === 'bull_engulf')!.strength).toBe(3);
  });
  it('空頭吞噬', () => {
    const s = last([...pfx('flat'), bar(100, 101.7, 99.9, 101.5), bar(102.5, 102.6, 99.4, 99.5)]);
    expect(s.find((x) => x.key === 'bear_engulf')).toMatchObject({ direction: '偏空' });
  });
  it('只蓋住一半 → 不算', () => {
    expect(keys([...pfx('flat'), bar(100, 100.2, 97.9, 98), bar(98.5, 100.7, 98.4, 100.5)])).not.toContain('bull_engulf');
  });
  it('兩端剛好都相等(同樣大小的實體)→ TA-Lib 不算,本專案同樣不算', () => {
    expect(keys([...pfx('flat'), bar(100, 100.2, 98.9, 99), bar(99, 100.1, 98.9, 100)])).not.toContain('bull_engulf');
  });
  it('一端相等、另一端更大 → 算(TA-Lib 的寬鬆處)', () => {
    expect(keys([...pfx('flat'), bar(100, 100.2, 98.9, 99), bar(99, 100.4, 98.9, 100.2)])).toContain('bull_engulf');
  });
  it('今日實體更小但被包在裡面 → 不算', () => {
    expect(keys([...pfx('flat'), bar(100, 100.2, 97.9, 98), bar(98.5, 99.6, 98.4, 99.5)])).not.toContain('bull_engulf');
  });
});

describe('晨星 / 夜星(TA-Lib 預設 penetration 0.3)', () => {
  const m1 = bar(100, 100.2, 94.8, 95); // 長黑,實體 5
  const m2 = bar(93.5, 94, 93.3, 93.8); // 小實體,整體低於第一根實體底 95
  it('晨星:第三根收盤超過 95 + 5×0.3 = 96.5 → 算', () => {
    expect(last([...pfx('flat'), m1, m2, bar(93.9, 98.1, 93.8, 98)]).find((x) => x.key === 'morning_star')).toMatchObject({ direction: '偏多', strength: 3 });
  });
  it('收在 96(沒到 96.5)→ 不算', () => {
    expect(keys([...pfx('flat'), m1, m2, bar(93.9, 96.1, 93.8, 96)])).not.toContain('morning_star');
  });
  it('收在 96.6:超過 30% 但沒過一半(97.5)→ TA-Lib 算,本專案採 TA-Lib 所以也算', () => {
    expect(keys([...pfx('flat'), m1, m2, bar(93.9, 96.7, 93.8, 96.6)])).toContain('morning_star');
  });
  it('第二根沒有跳空 → 不算', () => {
    expect(keys([...pfx('flat'), m1, bar(95.5, 96, 95.2, 95.8), bar(95.9, 100.1, 95.8, 100)])).not.toContain('morning_star');
  });
  it('第一根實體 0.4(不大於前 10 根平均 0.5)→ 不算', () => {
    expect(keys([...pfx('flat'), bar(100, 100.2, 99.5, 99.6), bar(98.0, 98.2, 97.5, 97.8), bar(97.9, 100.5, 97.8, 100.4)])).not.toContain('morning_star');
  });
  it('夜星:第三根收盤低於 105 − 5×0.3 = 103.5 → 算', () => {
    const e = last([...pfx('flat'), bar(100, 105.2, 99.8, 105), bar(106.5, 106.7, 106, 106.2), bar(106, 106.1, 101.9, 102)]);
    expect(e.find((x) => x.key === 'evening_star')).toMatchObject({ direction: '偏空', strength: 3 });
  });
  it('夜星:收在 104(沒低於 103.5)→ 不算', () => {
    expect(keys([...pfx('flat'), bar(100, 105.2, 99.8, 105), bar(106.5, 106.7, 106, 106.2), bar(106, 106.1, 103.9, 104)])).not.toContain('evening_star');
  });
});

describe('detectPatterns / latestPatternSignals', () => {
  const bars = [...pfx('flat'), bar(100, 103.2, 99.8, 103, 'late-1'), bar(103, 103.1, 102.9, 103.05, 'late-2')];
  it('回傳由新到舊,且只含有型態的日子', () => {
    const hits = detectPatterns(bars, 60);
    expect(hits.length).toBeGreaterThan(0);
    for (let i = 1; i < hits.length; i++) expect(hits[i - 1]!.index).toBeGreaterThan(hits[i]!.index);
    expect(hits.every((h) => h.signals.length > 0)).toBe(true);
    expect(hits.find((h) => h.date === 'late-1')!.signals.map((s) => s.key)).toContain('long_red');
  });
  it('lastN 限制往回看的範圍', () => {
    expect(detectPatterns(bars, 1).every((h) => h.index >= bars.length - 1)).toBe(true);
  });
  it('latestPatternSignals 只看最後一根', () => {
    expect(latestPatternSignals([...pfx('flat'), bar(100, 103.2, 99.8, 103)]).map((s) => s.key)).toContain('long_red');
  });
  it('資料太短(不足 10 根可算平均)不會出錯也不會亂報', () => {
    expect(detectPatternsAt([bar(1, 2, 0.5, 1.5), bar(1.5, 3, 1.4, 2.9)], 1)).toEqual([]);
  });
});

describe('文案規範', () => {
  it('每則都有說明、限制、判斷依據;限制提醒單一 K 線準確度有限;依據註明參考來源', () => {
    for (const [k, t] of Object.entries(PATTERN_TEXTS)) {
      expect(t.explanation.length, k).toBeGreaterThan(15);
      expect(t.limitation.includes('準確度有限'), k).toBe(true);
      expect(t.basis.includes('TA-Lib'), k).toBe(true);
    }
  });
  it('不使用指令式買賣用語', () => {
    for (const [k, t] of Object.entries(PATTERN_TEXTS)) {
      for (const w of ['買進', '賣出', '建議進場', '建議買', '建議賣', '加碼']) {
        expect(`${t.name}${t.explanation}${t.limitation}${t.basis}`.includes(w), `${k} 含「${w}」`).toBe(false);
      }
    }
  });
});
