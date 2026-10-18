import { sma, type Bar } from './indicators';
import { detectPatternsAt } from './patterns';
import type { Direction } from './signals';

/**
 * 型態歷史統計:某個型態在資料期間內出現幾次,以及出現當天收盤後 N 個交易日的平均報酬與上漲比例。
 * 同時算出「所有交易日」的基準值,才知道型態之後的表現是不是真的和平常不同。
 *
 * 限制(畫面上也要明講):
 * - 資料期間只有約一年,單一型態出現次數常常只有個位數到幾十次。
 * - 標的是「現在」市值最大的股票,本來就偏強(倖存者偏誤),且期間可能整體偏多或偏空。
 * - 以訊號當天收盤價為起點,實際上無法在收盤價成交;沒有扣手續費與稅。
 * - 描述過去,不代表未來。
 */
export interface PatternStat {
  key: string;
  name: string;
  direction: Direction;
  n: number;
  /** 出現後 horizon 個交易日的平均報酬(%) */
  avgRet: number;
  /** 出現後 horizon 個交易日上漲的比例(0~1) */
  upRate: number;
}

export interface PatternStatsResult {
  horizon: number;
  stocks: number;
  baseline: { n: number; avgRet: number; upRate: number };
  patterns: PatternStat[];
}

/** 型態判斷需要足夠的前導資料(MA20、趨勢、10 根平均),從第 30 根開始統計 */
const START = 30;

export function computePatternStats(all: Bar[][], horizon = 5): PatternStatsResult {
  const base = { n: 0, sum: 0, up: 0 };
  const by = new Map<string, { name: string; direction: Direction; n: number; sum: number; up: number }>();
  let stocks = 0;

  for (const bars of all) {
    if (bars.length < START + horizon + 1) continue;
    stocks++;
    const ma20 = sma(bars.map((b) => b.close), 20);
    for (let i = START; i + horizon < bars.length; i++) {
      const ret = (bars[i + horizon]!.close / bars[i]!.close - 1) * 100;
      const up = ret > 0 ? 1 : 0;
      base.n++;
      base.sum += ret;
      base.up += up;
      for (const s of detectPatternsAt(bars, i, ma20)) {
        const e = by.get(s.key) ?? { name: s.name, direction: s.direction, n: 0, sum: 0, up: 0 };
        e.n++;
        e.sum += ret;
        e.up += up;
        by.set(s.key, e);
      }
    }
  }

  const round = (x: number, d = 4) => Math.round(x * 10 ** d) / 10 ** d;
  return {
    horizon,
    stocks,
    baseline: { n: base.n, avgRet: base.n ? round(base.sum / base.n) : 0, upRate: base.n ? round(base.up / base.n) : 0 },
    patterns: [...by.entries()]
      .map(([key, e]) => ({ key, name: e.name, direction: e.direction, n: e.n, avgRet: round(e.sum / e.n), upRate: round(e.up / e.n) }))
      .sort((a, b) => b.n - a.n),
  };
}
