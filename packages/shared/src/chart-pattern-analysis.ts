import { CHART_PATTERN_TEXTS } from './chart-pattern-texts';
import { detectChartPatterns, type ChartPattern, type ChartPatternKey } from './chart-patterns';
import type { Bar } from './indicators';
import type { Direction, Signal, Strength } from './signals';

/** 價格形態的訊號與歷史統計(與辨識邏輯分開放,避免和文案檔互相匯入)。 */

/**
 * 目前仍有參考意義的價格形態訊號(寫入每日訊號):
 * - 形成中:最後一個關鍵轉折在最近 15 根以內 → 強度 1
 * - 已突破:突破發生在最近 10 根以內 → 強度 2
 */
export function chartPatternSignals(bars: Bar[], patterns: ChartPattern[] = detectChartPatterns(bars)): Signal[] {
  const last = bars.length - 1;
  const out: Signal[] = [];
  for (const p of patterns) {
    const t = CHART_PATTERN_TEXTS[p.key];
    const fresh = p.status === '形成中' ? last - p.endIndex <= 15 : p.breakoutIndex !== null && last - p.breakoutIndex <= 10;
    if (!fresh) continue;
    const suffix = p.status === '已突破' ? (p.direction === '偏空' || p.key === 'hs_top' || p.key === 'double_top' ? '(已跌破)' : '(已突破)') : '(形成中)';
    out.push({
      key: `cp_${p.key}`,
      category: '型態',
      name: `${p.name}${suffix}`,
      direction: p.direction,
      strength: (p.status === '已突破' ? 2 : 1) as Strength,
      explanation: t.explanation,
      limitation: t.limitation,
      basis: t.basis,
    });
  }
  return out;
}

export interface ChartPatternStat {
  key: ChartPatternKey;
  name: string;
  direction: Direction;
  n: number;
  avgRet: number;
  upRate: number;
}

export interface ChartPatternStatsResult {
  horizon: number;
  stocks: number;
  baseline: { n: number; avgRet: number; upRate: number };
  patterns: ChartPatternStat[];
}

/** 統計從這根 K 線開始(需要足夠的前導資料才能辨識形態) */
const STATS_START = 80;

/** 資料庫 pattern_stats 的 key:形態 + 突破方向,例如 cp:tri_sym:偏多 */
export const chartStatKey = (key: ChartPatternKey, direction: Direction) => `cp:${key}:${direction}`;

/**
 * 價格形態的歷史統計:以「突破當天」為事件(每個形態只算第一次突破),
 * 看事件日收盤後 horizon 個交易日的平均報酬與上漲比例,並與「所有可統計交易日」的基準比較。
 * 每一天只用當天以前的資料辨識,不偷看未來。限制與 K 線型態的統計相同(樣本短、倖存者偏誤、沒扣成本)。
 */
export function computeChartPatternStats(all: Bar[][], horizon = 10): ChartPatternStatsResult {
  const base = { n: 0, sum: 0, up: 0 };
  // 以「形態 + 突破方向」分組:三角形往上或往下突破的結果不能混在一起
  const by = new Map<string, { key: ChartPatternKey; name: string; direction: Direction; n: number; sum: number; up: number }>();
  let stocks = 0;
  for (const bars of all) {
    if (bars.length < STATS_START + horizon + 1) continue;
    stocks++;
    for (let i = STATS_START; i + horizon < bars.length; i++) {
      const ret = (bars[i + horizon]!.close / bars[i]!.close - 1) * 100;
      const up = ret > 0 ? 1 : 0;
      base.n++;
      base.sum += ret;
      base.up += up;
      for (const p of detectChartPatterns(bars.slice(0, i + 1))) {
        if (p.breakoutIndex !== i) continue;
        const gk = `${p.key}|${p.direction}`;
        const e = by.get(gk) ?? { key: p.key, name: p.name, direction: p.direction, n: 0, sum: 0, up: 0 };
        e.n++;
        e.sum += ret;
        e.up += up;
        by.set(gk, e);
      }
    }
  }
  const r = (x: number) => Math.round(x * 10000) / 10000;
  return {
    horizon,
    stocks,
    baseline: { n: base.n, avgRet: base.n ? r(base.sum / base.n) : 0, upRate: base.n ? r(base.up / base.n) : 0 },
    patterns: [...by.values()].map((e) => ({ key: e.key, name: e.name, direction: e.direction, n: e.n, avgRet: r(e.sum / e.n), upRate: r(e.up / e.n) })).sort((a, b) => b.n - a.n),
  };
}
