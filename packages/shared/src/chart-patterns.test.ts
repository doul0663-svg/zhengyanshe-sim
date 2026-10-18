import { describe, expect, it } from 'vitest';
import type { Bar } from './indicators';
import { CP, detectChartPatterns, lineAt } from './chart-patterns';

/**
 * 以分段直線建立價格路徑:start 為起點,legs 每段 [目標價, 根數]。
 * 每根 K 線高低各離收盤 0.3(所以轉折點的價格 = 轉折收盤 ± 0.3)。
 */
function path(start: number, legs: [number, number][]): Bar[] {
  const closes = [start];
  for (const [target, n] of legs) {
    const from = closes[closes.length - 1]!;
    for (let i = 1; i <= n; i++) closes.push(from + ((target - from) * i) / n);
  }
  return closes.map((c, i) => ({ date: `d${i}`, open: c, high: c + 0.3, low: c - 0.3, close: c, volume: 1000 }));
}
const find = (bars: Bar[], key: string) => detectChartPatterns(bars).find((p) => p.key === key);

describe('lineAt', () => {
  const l = { from: { index: 10, date: 'a', price: 100 }, to: { index: 20, date: 'b', price: 110 } };
  it('線性內插與外插', () => {
    expect(lineAt(l, 15)).toBe(105);
    expect(lineAt(l, 30)).toBe(120);
    expect(lineAt(l, 0)).toBe(90);
  });
  it('兩點同一索引時回傳起點價格', () => {
    expect(lineAt({ from: l.from, to: l.from }, 99)).toBe(100);
  });
});

describe('W 底(雙重底)', () => {
  // 130 → 100(底 1)→ 115(頸線高點)→ 101(底 2)→ 118(突破 115.3 頸線)
  const w = path(130, [[100, 20], [115, 12], [101, 12], [118, 10]]);
  it('辨識出 W 底:兩底、頸線高點、頸線價位', () => {
    const p = find(w, 'double_bottom')!;
    expect(p).toBeTruthy();
    expect(p.direction).toBe('偏多');
    expect(p.points.map((x) => x.label)).toEqual(['底 1', '頸線高點', '底 2']);
    expect(p.points[0]!.price).toBeCloseTo(99.7, 5);
    expect(p.points[1]!.price).toBeCloseTo(115.3, 5);
    expect(p.points[2]!.price).toBeCloseTo(100.7, 5);
    expect(p.lines[0]!.label).toBe('頸線');
    expect(p.lines[0]!.from.price).toBeCloseTo(115.3, 5);
    expect(p.lines[0]!.to.price).toBeCloseTo(115.3, 5); // 水平頸線,延伸到最後一根
    expect(p.lines[0]!.to.index).toBe(w.length - 1);
  });
  it('收盤站上頸線 → 已突破,記錄突破的那一根', () => {
    const p = find(w, 'double_bottom')!;
    expect(p.status).toBe('已突破');
    expect(p.breakoutIndex).toBe(53);
    expect(w[53]!.close).toBeGreaterThan(115.3);
    expect(w[52]!.close).toBeLessThan(115.3);
  });
  it('只看到突破之前的資料時 → 形成中(偵測不會偷看未來)', () => {
    const p = find(w.slice(0, 51), 'double_bottom')!;
    expect(p.status).toBe('形成中');
    expect(p.breakoutIndex).toBeNull();
  });
  it('第二個底還沒被反彈 5% 確認 → 不辨識(只使用已確認的轉折點)', () => {
    expect(find(path(130, [[100, 20], [115, 12], [101, 12], [103, 3]]), 'double_bottom')).toBeUndefined();
  });
  it('兩底價差超過 3% → 不算', () => {
    expect(find(path(130, [[100, 20], [115, 12], [108, 12], [125, 10]]), 'double_bottom')).toBeUndefined();
  });
  it('中間反彈不到 7% → 不算', () => {
    expect(find(path(130, [[100, 20], [106, 12], [100.5, 12], [118, 10]]), 'double_bottom')).toBeUndefined();
  });
  it('兩底間隔不到 10 根 → 不算', () => {
    expect(find(path(130, [[100, 12], [112, 4], [100.5, 4], [118, 10]]), 'double_bottom')).toBeUndefined();
  });
  it('第二個底已被確認、尚未突破頸線,之後卻跌破前低 3% 以上(形態失敗)→ 不算', () => {
    // 先反彈到 107 讓第二個底(101)被確認為轉折,再跌到 93(< 99.7 × 0.97)
    const failed = path(130, [[100, 20], [115, 12], [101, 12], [107, 4], [93, 8]]);
    expect(find(path(130, [[100, 20], [115, 12], [101, 12], [107, 4]]), 'double_bottom')).toBeTruthy(); // 對照:失敗之前是有的
    expect(find(failed, 'double_bottom')).toBeUndefined();
  });
  it('前面沒有下跌(沒有比底部高 7% 的前高)→ 不算', () => {
    expect(find(path(100, [[100, 5], [115, 12], [101, 12], [118, 10]]), 'double_bottom')).toBeUndefined();
  });
  it('太久以前的形態(最後轉折距今超過 90 根)不回報', () => {
    const old = path(130, [[100, 20], [115, 12], [101, 12], [118, 10], [119, 100]]);
    expect(find(old, 'double_bottom')).toBeUndefined();
  });
});

describe('M 頭(雙重頂)', () => {
  const m = path(70, [[100, 20], [86, 12], [99, 12], [82, 10]]);
  it('辨識出 M 頭並在跌破頸線後標示已突破', () => {
    const p = find(m, 'double_top')!;
    expect(p).toBeTruthy();
    expect(p.direction).toBe('偏空');
    expect(p.points.map((x) => x.label)).toEqual(['頂 1', '頸線低點', '頂 2']);
    expect(p.status).toBe('已突破');
    expect(m[p.breakoutIndex!]!.close).toBeLessThan(p.points[1]!.price);
  });
  it('尚未跌破頸線 → 形成中', () => {
    expect(find(m.slice(0, 50), 'double_top')!.status).toBe('形成中');
  });
  it('兩頂價差超過 3% → 不算', () => {
    expect(find(path(70, [[100, 20], [86, 12], [92, 12], [80, 10]]), 'double_top')).toBeUndefined();
  });
});

describe('頭肩頂', () => {
  // 100 → 左肩 120 → 108 → 頭 135 → 109 → 右肩 121 → 100(跌破頸線)
  const hs = path(100, [[120, 10], [108, 8], [135, 12], [109, 12], [121, 10], [100, 12]]);
  it('辨識出左肩、頭、右肩與頸線', () => {
    const p = find(hs, 'hs_top')!;
    expect(p).toBeTruthy();
    expect(p.direction).toBe('偏空');
    expect(p.points.map((x) => x.label)).toEqual(['左肩', '頸線點 1', '頭', '頸線點 2', '右肩']);
    expect(p.points[2]!.price).toBeGreaterThan(p.points[0]!.price);
    expect(p.points[2]!.price).toBeGreaterThan(p.points[4]!.price);
    expect(p.lines[0]!.label).toBe('頸線');
  });
  it('收盤跌破傾斜的頸線 → 已突破', () => {
    const p = find(hs, 'hs_top')!;
    expect(p.status).toBe('已突破');
    const neck = { from: p.points[1]!, to: p.points[3]! };
    expect(hs[p.breakoutIndex!]!.close).toBeLessThan(lineAt(neck, p.breakoutIndex!));
    expect(hs[p.breakoutIndex! - 1]!.close).toBeGreaterThanOrEqual(lineAt(neck, p.breakoutIndex! - 1));
  });
  it('右肩剛形成、尚未跌破 → 形成中', () => {
    expect(find(hs.slice(0, 58), 'hs_top')!.status).toBe('形成中');
  });
  it('頭只比肩高 1%(不到 3%)→ 不算', () => {
    expect(find(path(100, [[120, 10], [108, 8], [122, 12], [109, 12], [121, 10], [100, 12]]), 'hs_top')).toBeUndefined();
  });
  it('兩肩高度差超過 10% → 不算', () => {
    expect(find(path(100, [[120, 10], [108, 8], [135, 12], [109, 12], [112, 10], [100, 12]]), 'hs_top')).toBeUndefined();
  });
  it('右肩已被確認、尚未跌破頸線,之後卻創新高超過頭部(形態失敗)→ 不算', () => {
    // 右肩 121 之後先回落到 114(確認右肩),再漲到 140(超過頭部 135.3)
    const upTo = [[120, 10], [108, 8], [135, 12], [109, 12], [121, 10], [114, 6]] as [number, number][];
    expect(find(path(100, upTo), 'hs_top')).toBeTruthy(); // 對照:失敗之前是有的
    expect(find(path(100, [...upTo, [140, 14]]), 'hs_top')).toBeUndefined();
  });
});

describe('頭肩底', () => {
  const hsb = path(100, [[80, 10], [92, 8], [65, 12], [91, 12], [79, 10], [100, 12]]);
  it('辨識出頭肩底,站上頸線 → 已突破、偏多', () => {
    const p = find(hsb, 'hs_bottom')!;
    expect(p).toBeTruthy();
    expect(p.direction).toBe('偏多');
    expect(p.status).toBe('已突破');
    expect(p.points[2]!.price).toBeLessThan(p.points[0]!.price);
    expect(p.points[2]!.price).toBeLessThan(p.points[4]!.price);
  });
});

describe('三角收斂', () => {
  it('對稱三角收斂:高點下降、低點上升、兩邊線收斂於未來', () => {
    const t = path(100, [[130, 15], [105, 10], [124, 10], [112, 8], [119, 4]]);
    const p = find(t, 'tri_sym')!;
    expect(p).toBeTruthy();
    expect(p.direction).toBe('中性');
    expect(p.status).toBe('形成中');
    expect(p.lines.map((l) => l.label)).toEqual(['上緣', '下緣']);
    expect(p.points.map((x) => x.label)).toEqual(['高點 1', '低點 1', '高點 2', '低點 2']);
    // 兩條邊線往右延伸會越靠越近
    const gapStart = lineAt(p.lines[0]!, p.startIndex) - lineAt(p.lines[1]!, p.startIndex);
    const gapEnd = lineAt(p.lines[0]!, t.length - 1) - lineAt(p.lines[1]!, t.length - 1);
    expect(gapEnd).toBeLessThan(gapStart);
  });
  it('收盤突破上緣 → 已突破、偏多', () => {
    const t = path(100, [[130, 15], [105, 10], [124, 10], [112, 8], [128, 8]]);
    const p = find(t, 'tri_sym')!;
    expect(p.status).toBe('已突破');
    expect(p.direction).toBe('偏多');
    expect(t[p.breakoutIndex!]!.close).toBeGreaterThan(lineAt(p.lines[0]!, p.breakoutIndex!));
  });
  it('收盤跌破下緣 → 已突破、偏空', () => {
    const t = path(100, [[130, 15], [105, 10], [124, 10], [112, 8], [100, 6]]);
    const p = find(t, 'tri_sym')!;
    expect(p.status).toBe('已突破');
    expect(p.direction).toBe('偏空');
  });
  it('上升三角形:高點持平、低點上升(傾向偏多)', () => {
    const t = path(100, [[120, 10], [108, 8], [120.5, 10], [113, 8], [119, 4]]);
    const p = find(t, 'tri_asc')!;
    expect(p).toBeTruthy();
    expect(p.direction).toBe('偏多');
    expect(find(t, 'tri_sym')).toBeUndefined();
  });
  it('下降三角形:低點持平、高點下降(傾向偏空)', () => {
    const t = path(100, [[80, 10], [92, 8], [79.5, 10], [87, 8], [82, 4]]);
    const p = find(t, 'tri_desc')!;
    expect(p).toBeTruthy();
    expect(p.direction).toBe('偏空');
  });
  it('跨度不足 15 根 → 不算', () => {
    expect(find(path(100, [[116, 3], [104, 3], [114, 3], [106, 3], [112, 2]]), 'tri_sym')).toBeUndefined();
  });
  it('邊線不收斂(高點下降、低點也下降)→ 不是三角形', () => {
    const t = path(100, [[130, 15], [100, 10], [120, 10], [90, 8], [96, 4]]);
    expect(find(t, 'tri_sym')).toBeUndefined();
  });
});

describe('沒有形態的情況', () => {
  it('單邊上漲、持平、資料太短 → 空陣列', () => {
    expect(detectChartPatterns(path(100, [[160, 60]]))).toEqual([]);
    expect(detectChartPatterns(path(100, [[100.5, 60]]))).toEqual([]);
    expect(detectChartPatterns(path(100, [[103, 3]]))).toEqual([]);
  });
  it('結果依關鍵轉折的結束位置由新到舊', () => {
    const t = path(100, [[130, 15], [105, 10], [124, 10], [112, 8], [119, 4]]);
    const r = detectChartPatterns(t);
    for (let i = 1; i < r.length; i++) expect(r[i - 1]!.endIndex).toBeGreaterThanOrEqual(r[i]!.endIndex);
  });
  it('門檻常數與文件一致', () => {
    expect(CP.zigzagThreshold).toBe(0.05);
    expect(CP.doubleTolerance).toBe(0.03);
    expect(CP.maxAge).toBe(90);
  });
});
