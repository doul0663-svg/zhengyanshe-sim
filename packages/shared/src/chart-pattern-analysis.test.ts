import { describe, expect, it } from 'vitest';
import { chartPatternSignals, computeChartPatternStats } from './chart-pattern-analysis';
import { CHART_PATTERN_TEXTS } from './chart-pattern-texts';
import { CP, detectChartPatterns } from './chart-patterns';
import type { Bar } from './indicators';

function path(start: number, legs: [number, number][]): Bar[] {
  const closes = [start];
  for (const [target, n] of legs) {
    const from = closes[closes.length - 1]!;
    for (let i = 1; i <= n; i++) closes.push(from + ((target - from) * i) / n);
  }
  return closes.map((c, i) => ({ date: `d${i}`, open: c, high: c + 0.3, low: c - 0.3, close: c, volume: 1000 }));
}

describe('文案', () => {
  it('七種形態都有說明、限制、判斷依據', () => {
    const keys = Object.keys(CHART_PATTERN_TEXTS);
    expect(keys.sort()).toEqual(['double_bottom', 'double_top', 'hs_bottom', 'hs_top', 'tri_asc', 'tri_desc', 'tri_sym']);
    for (const [k, t] of Object.entries(CHART_PATTERN_TEXTS)) {
      expect(t.explanation.length, k).toBeGreaterThan(30);
      expect(t.limitation.length, k).toBeGreaterThan(20);
      expect(t.basis.includes('沒有公定的數字門檻'), k).toBe(true);
      expect(t.basis.includes('Bulkowski'), k).toBe(true);
    }
  });
  it('判斷依據裡的門檻數字取自程式常數(文字與程式一致)', () => {
    const w = CHART_PATTERN_TEXTS.double_bottom.basis;
    expect(w).toContain(`${Math.round(CP.zigzagThreshold * 100)}%`);
    expect(w).toContain(`≤ ${Math.round(CP.doubleTolerance * 100)}%`);
    expect(w).toContain(`${CP.doubleMinSpacing}–${CP.doubleMaxSpacing}`);
    expect(CHART_PATTERN_TEXTS.hs_top.basis).toContain(`${CP.hsMinSpan} 根`);
    expect(CHART_PATTERN_TEXTS.tri_sym.basis).toContain(`${CP.triMinSpan} 根`);
  });
  it('不使用指令式買賣用語', () => {
    for (const [k, t] of Object.entries(CHART_PATTERN_TEXTS)) {
      for (const w of ['買進', '賣出', '建議進場', '建議買', '建議賣', '加碼', '目標價']) {
        expect(`${t.explanation}${t.limitation}${t.basis}`.includes(w), `${k} 含「${w}」`).toBe(false);
      }
    }
  });
});

describe('chartPatternSignals', () => {
  const w = path(130, [[100, 20], [115, 12], [101, 12], [118, 10]]); // 最後一根 54;突破在 53;底 2 在 44

  it('剛突破的 W 底 → 偏多訊號,強度 2,附判斷依據', () => {
    const s = chartPatternSignals(w).find((x) => x.key === 'cp_double_bottom')!;
    expect(s).toMatchObject({ category: '型態', direction: '偏多', strength: 2, name: 'W 底(雙重底)(已突破)' });
    expect(s.basis).toContain('ZigZag');
  });
  it('形成中且關鍵轉折在 15 根內 → 強度 1', () => {
    const s = chartPatternSignals(w.slice(0, 51)).find((x) => x.key === 'cp_double_bottom')!;
    expect(s).toMatchObject({ strength: 1, name: 'W 底(雙重底)(形成中)' });
  });
  it('突破已超過 10 根 → 不再產生訊號', () => {
    const old = path(130, [[100, 20], [115, 12], [101, 12], [118, 10], [119, 20]]);
    expect(chartPatternSignals(old).some((x) => x.key === 'cp_double_bottom')).toBe(false);
  });
  it('M 頭跌破頸線 → 偏空,標示「已跌破」', () => {
    const m = path(70, [[100, 20], [86, 12], [99, 12], [82, 10]]);
    const s = chartPatternSignals(m).find((x) => x.key === 'cp_double_top')!;
    expect(s).toMatchObject({ direction: '偏空', name: 'M 頭(雙重頂)(已跌破)' });
  });
  it('沒有形態 → 空陣列', () => {
    expect(chartPatternSignals(path(100, [[160, 60]]))).toEqual([]);
  });
});

describe('computeChartPatternStats', () => {
  // 70 根橫盤 → 下跌 → W 底 → 突破後續漲
  const bars = path(130, [[130, 70], [100, 20], [115, 12], [101, 12], [118, 10], [140, 25]]);
  const breakout = detectChartPatterns(bars).find((p) => p.key === 'double_bottom')!.breakoutIndex!;

  it('以突破當天為事件,統計之後 10 個交易日的報酬', () => {
    const r = computeChartPatternStats([bars], 10);
    const w = r.patterns.find((p) => p.key === 'double_bottom')!;
    expect(w.n).toBe(1);
    expect(w.avgRet).toBeCloseTo((bars[breakout + 10]!.close / bars[breakout]!.close - 1) * 100, 3);
    expect(w.upRate).toBe(1);
    expect(w.direction).toBe('偏多');
  });
  it('每個形態的突破只算一次(之後幾天仍在突破狀態也不重複計)', () => {
    const r = computeChartPatternStats([bars], 10);
    expect(r.patterns.find((p) => p.key === 'double_bottom')!.n).toBe(1);
  });
  it('基準 = 所有可統計交易日(第 80 根起、到倒數第 horizon+1 根)', () => {
    const r = computeChartPatternStats([bars], 10);
    expect(r.baseline.n).toBe(bars.length - 80 - 10);
    expect(r.stocks).toBe(1);
    expect(r.horizon).toBe(10);
  });
  it('多檔會合併;資料太短的被略過;沒有資料不出錯', () => {
    expect(computeChartPatternStats([bars, bars], 10).patterns.find((p) => p.key === 'double_bottom')!.n).toBe(2);
    expect(computeChartPatternStats([bars.slice(0, 50)], 10).stocks).toBe(0);
    expect(computeChartPatternStats([], 10)).toMatchObject({ stocks: 0, patterns: [], baseline: { n: 0 } });
  });
});
