import type { Bar } from './indicators';

/**
 * 轉折點、支撐壓力、趨勢通道。三者都採通行的標準算法,參數可調,並且一律由程式計算。
 *
 * 1. 轉折點:ZigZag。價格從上一個極值反向走超過 threshold(例如 5%)才確認一個轉折,
 *    過濾掉小幅雜訊。最後一個極值「尚未確認」,會隨新價格改變(ZigZag 的已知特性)。
 * 2. 支撐壓力:把已確認的轉折價格由小到大排序,相鄰價差在 tolerance(預設 1.5%)內的歸為同一群,
 *    同一價位被轉折點碰過 2 次以上才算數,碰得愈多愈明顯。
 * 3. 趨勢通道:線性迴歸通道。對最近 N 日收盤價做最小平方法直線,上下軌 = 迴歸線 ± k 個殘差標準差(預設 k = 2,
 *    也是多數看盤軟體的預設)。
 *
 * 限制:以上都是對「過去價格」的描述,轉折點要事後才能確認;沒有任何一組參數是唯一正確的。
 */

export interface Pivot {
  index: number;
  date: string;
  price: number;
  type: 'high' | 'low';
  /** false = 最後一個極值,尚未被反向走勢確認 */
  confirmed: boolean;
}

export function zigzag(bars: Bar[], threshold: number): Pivot[] {
  const n = bars.length;
  if (n < 2 || !(threshold > 0)) return [];
  const pivots: Pivot[] = [];
  const push = (index: number, price: number, type: 'high' | 'low', confirmed: boolean) =>
    pivots.push({ index, date: bars[index]!.date, price, type, confirmed });

  // 先找出第一個方向:從開頭起,高點或低點先走出 threshold 幅度
  let hiIdx = 0;
  let loIdx = 0;
  let dir: 'up' | 'down' | null = null;
  let i = 1;
  for (; i < n; i++) {
    if (bars[i]!.high > bars[hiIdx]!.high) hiIdx = i;
    if (bars[i]!.low < bars[loIdx]!.low) loIdx = i;
    if (bars[hiIdx]!.high >= bars[loIdx]!.low * (1 + threshold) && hiIdx > loIdx) {
      push(loIdx, bars[loIdx]!.low, 'low', true);
      dir = 'up';
      break;
    }
    if (bars[loIdx]!.low <= bars[hiIdx]!.high * (1 - threshold) && loIdx > hiIdx) {
      push(hiIdx, bars[hiIdx]!.high, 'high', true);
      dir = 'down';
      break;
    }
  }
  if (dir === null) return [];

  let extIdx = dir === 'up' ? hiIdx : loIdx; // 目前方向上的極值位置
  for (i = i + 1; i < n; i++) {
    const b = bars[i]!;
    if (dir === 'up') {
      if (b.high > bars[extIdx]!.high) extIdx = i;
      else if (b.low <= bars[extIdx]!.high * (1 - threshold)) {
        push(extIdx, bars[extIdx]!.high, 'high', true);
        dir = 'down';
        extIdx = i;
      }
    } else {
      if (b.low < bars[extIdx]!.low) extIdx = i;
      else if (b.high >= bars[extIdx]!.low * (1 + threshold)) {
        push(extIdx, bars[extIdx]!.low, 'low', true);
        dir = 'up';
        extIdx = i;
      }
    }
  }
  // 最後一個尚未確認的極值
  push(extIdx, dir === 'up' ? bars[extIdx]!.high : bars[extIdx]!.low, dir === 'up' ? 'high' : 'low', false);
  return pivots;
}

export interface Level {
  /** 同一群轉折價格的平均 */
  price: number;
  /** 被轉折點碰過的次數 */
  touches: number;
  /** 相對最新收盤價:低於為支撐、高於為壓力 */
  kind: '支撐' | '壓力';
  /** 與最新收盤價的距離(%,正數 = 在上方) */
  distancePct: number;
}

/** 由已確認的轉折點歸納支撐與壓力價位;各取離最新收盤價最近的 maxEach 個。 */
export function supportResistance(pivots: Pivot[], lastClose: number, tolerance = 0.015, maxEach = 3): Level[] {
  const prices = pivots.filter((p) => p.confirmed).map((p) => p.price).sort((a, b) => a - b);
  const groups: number[][] = [];
  for (const p of prices) {
    const g = groups[groups.length - 1];
    if (g && p <= (g.reduce((a, b) => a + b, 0) / g.length) * (1 + tolerance)) g.push(p);
    else groups.push([p]);
  }
  const levels: Level[] = groups
    .filter((g) => g.length >= 2)
    .map((g) => {
      const price = g.reduce((a, b) => a + b, 0) / g.length;
      return { price, touches: g.length, kind: price < lastClose ? ('支撐' as const) : ('壓力' as const), distancePct: (price / lastClose - 1) * 100 };
    });
  const pick = (kind: Level['kind']) =>
    levels
      .filter((l) => l.kind === kind)
      .sort((a, b) => Math.abs(a.distancePct) - Math.abs(b.distancePct))
      .slice(0, maxEach);
  return [...pick('壓力'), ...pick('支撐')];
}

export interface RegressionChannel {
  /** 通道涵蓋的第一根、最後一根 K 線索引 */
  startIndex: number;
  endIndex: number;
  /** 迴歸線每日斜率(價格單位/日)與以平均價換算的每日斜率(%) */
  slope: number;
  slopePctPerDay: number;
  /** 決定係數 R²(0~1):越接近 1 代表價格越貼近直線 */
  r2: number;
  /** 殘差標準差 */
  std: number;
  k: number;
  /** 每根 K 線的中線、上軌、下軌(長度 = endIndex − startIndex + 1) */
  mid: number[];
  upper: number[];
  lower: number[];
  /** 最新收盤價在通道中的位置:0 = 下軌、0.5 = 中線、1 = 上軌(可超出 0~1) */
  position: number | null;
}

/** 對最近 n 根收盤價做線性迴歸通道。資料少於 3 根回傳 null。 */
export function regressionChannel(bars: Bar[], n: number, k = 2): RegressionChannel | null {
  const len = Math.min(n, bars.length);
  if (len < 3) return null;
  const startIndex = bars.length - len;
  const y = bars.slice(startIndex).map((b) => b.close);
  const xm = (len - 1) / 2;
  const ym = y.reduce((a, b) => a + b, 0) / len;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < len; i++) {
    sxy += (i - xm) * (y[i]! - ym);
    sxx += (i - xm) ** 2;
  }
  const slope = sxy / sxx;
  const intercept = ym - slope * xm;
  const fit = y.map((_, i) => intercept + slope * i);
  let ssRes = 0;
  let ssTot = 0;
  for (let i = 0; i < len; i++) {
    ssRes += (y[i]! - fit[i]!) ** 2;
    ssTot += (y[i]! - ym) ** 2;
  }
  const std = Math.sqrt(ssRes / len);
  const upper = fit.map((v) => v + k * std);
  const lower = fit.map((v) => v - k * std);
  const lastUpper = upper[len - 1]!;
  const lastLower = lower[len - 1]!;
  return {
    startIndex,
    endIndex: bars.length - 1,
    slope,
    slopePctPerDay: (slope / ym) * 100,
    r2: ssTot === 0 ? 1 : 1 - ssRes / ssTot,
    std,
    k,
    mid: fit,
    upper,
    lower,
    position: lastUpper === lastLower ? null : (y[len - 1]! - lastLower) / (lastUpper - lastLower),
  };
}
