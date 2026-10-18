import { CP, type ChartPatternKey } from './chart-patterns';

/**
 * 價格形態的說明文案。門檻數字直接取自 chart-patterns.ts 的常數,文字與程式不會不一致。
 * 只描述形態與其傳統解讀,不使用買賣指令用語;每則都要附上限制與判斷依據。
 */
export interface ChartPatternText {
  explanation: string;
  limitation: string;
  basis: string;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const COMMON_BASIS =
  '形態的名稱與基本形狀來自技術分析教科書(例如 Thomas Bulkowski《Encyclopedia of Chart Patterns》),但教科書沒有公定的數字門檻;以下門檻是本專案的選擇,沒有經過嚴格回測。';
const ZZ = `轉折點採 ZigZag(價格反向走 ${pct(CP.zigzagThreshold)} 才確認一個轉折,只用已確認的轉折點)`;
const COMMON_LIMIT = '不同的人畫出來的形態常常不一樣;門檻稍微改變,辨識結果就會改變。形態完成後也常出現假突破或失敗。';

export const CHART_PATTERN_TEXTS: Record<ChartPatternKey, ChartPatternText> = {
  double_bottom: {
    explanation:
      '價格兩度下探到接近同一水準後反彈,形成像字母 W 的底部。兩個底中間的高點畫一條水平的「頸線」;收盤站上頸線,傳統上視為底部形態完成、下跌趨勢可能轉為上漲。',
    limitation: `在站上頸線之前,它只是「可能的 W 底」;站上之後也常見假突破、回測頸線,甚至失敗(跌破前低)。${COMMON_LIMIT}`,
    basis: `${COMMON_BASIS}${ZZ};兩底價差 ≤ ${pct(CP.doubleTolerance)}、兩底間反彈 ≥ ${pct(CP.doubleMinDepth)}、兩底相隔 ${CP.doubleMinSpacing}–${CP.doubleMaxSpacing} 根 K 線;第一個底前 ${CP.priorLookback} 根內要有比底部高 ${pct(CP.doubleMinDepth)} 以上的前高(確認前面有下跌);收盤站上頸線視為突破;突破前若收盤跌破前低 ${pct(CP.doubleTolerance)} 以上視為失敗。`,
  },
  double_top: {
    explanation:
      '價格兩度上攻到接近同一水準後回落,形成像字母 M 的頭部。兩個頂中間的低點畫一條水平的「頸線」;收盤跌破頸線,傳統上視為頭部形態完成、上漲趨勢可能轉為下跌。',
    limitation: `在跌破頸線之前,它只是「可能的 M 頭」;跌破之後也常見假跌破、反彈回測頸線,甚至失敗(創新高)。${COMMON_LIMIT}`,
    basis: `${COMMON_BASIS}${ZZ};兩頂價差 ≤ ${pct(CP.doubleTolerance)}、兩頂間回檔 ≥ ${pct(CP.doubleMinDepth)}、兩頂相隔 ${CP.doubleMinSpacing}–${CP.doubleMaxSpacing} 根 K 線;第一個頂前 ${CP.priorLookback} 根內要有比頂部低 ${pct(CP.doubleMinDepth)} 以上的前低(確認前面有上漲);收盤跌破頸線視為突破;突破前若收盤漲過前高 ${pct(CP.doubleTolerance)} 以上視為失敗。`,
  },
  hs_top: {
    explanation:
      '價格依序走出左肩、更高的頭、與左肩高度相近的右肩,三個高點之間的兩個低點連成傾斜的「頸線」。收盤跌破頸線,傳統上視為上漲趨勢結束的頭部形態完成。',
    limitation: `頸線是用兩個低點拉出來的,高低點稍有不同,頸線的斜率與突破位置就會改變。右肩剛形成時還不能確定形態會完成。${COMMON_LIMIT}`,
    basis: `${COMMON_BASIS}${ZZ};頭部比兩肩至少高 ${pct(CP.headMargin)}、兩肩高度差 ≤ ${pct(CP.shoulderTolerance)}、兩個頸線低點差 ≤ ${pct(CP.neckTolerance)}、左肩到右肩至少 ${CP.hsMinSpan} 根 K 線;收盤跌破傾斜的頸線視為突破;突破前若收盤漲過頭部高點視為失敗。`,
  },
  hs_bottom: {
    explanation:
      '價格依序走出左肩、更低的頭、與左肩深度相近的右肩,三個低點之間的兩個高點連成傾斜的「頸線」。收盤站上頸線,傳統上視為下跌趨勢結束的底部形態完成。',
    limitation: `頸線是用兩個高點拉出來的,高低點稍有不同,頸線的斜率與突破位置就會改變。右肩剛形成時還不能確定形態會完成。${COMMON_LIMIT}`,
    basis: `${COMMON_BASIS}${ZZ};頭部比兩肩至少低 ${pct(CP.headMargin)}、兩肩深度差 ≤ ${pct(CP.shoulderTolerance)}、兩個頸線高點差 ≤ ${pct(CP.neckTolerance)}、左肩到右肩至少 ${CP.hsMinSpan} 根 K 線;收盤站上傾斜的頸線視為突破;突破前若收盤跌破頭部低點視為失敗。`,
  },
  tri_sym: {
    explanation:
      '價格的高點愈來愈低、低點愈來愈高,波動範圍像三角形一樣逐漸縮小,上緣與下緣兩條線往右會交會。傳統上視為多空力道趨於均衡,收盤突破上緣或跌破下緣後,通常會選擇方向。',
    limitation: `三角收斂本身沒有方向,方向要等實際突破;突破後常出現假突破。邊線只由最近 4 個轉折點拉出,稍有不同就會改變斜率。${COMMON_LIMIT}`,
    basis: `${COMMON_BASIS}${ZZ};取最近 4 個高低交替的轉折點,高點下降超過 ${pct(CP.slopeMinChange)} 且低點上升超過 ${pct(CP.slopeMinChange)};跨度至少 ${CP.triMinSpan} 根、最後轉折距今不超過 ${CP.triMaxAge} 根、兩邊線的交點在最後轉折之後且不超過跨度的 ${CP.triApexFactor} 倍;收盤超出上緣或下緣視為突破。`,
  },
  tri_asc: {
    explanation:
      '價格的高點大致持平(形成水平的壓力線)、低點愈來愈高,波動範圍往上緣收斂。傳統上視為買盤逐步墊高、持續挑戰同一個壓力,收盤突破上緣後較常往上。',
    limitation: `「傳統上偏多」只是統計上的傾向,不是保證;突破前仍可能向下跌破下緣。邊線只由最近 4 個轉折點拉出。${COMMON_LIMIT}`,
    basis: `${COMMON_BASIS}${ZZ};取最近 4 個高低交替的轉折點,兩個高點價差 ≤ ${pct(CP.flatTolerance)}(視為水平)且低點上升超過 ${pct(CP.slopeMinChange)};跨度至少 ${CP.triMinSpan} 根、最後轉折距今不超過 ${CP.triMaxAge} 根、兩邊線在未來交會;收盤超出上緣或下緣視為突破(方向以突破的那一邊為準)。`,
  },
  tri_desc: {
    explanation:
      '價格的低點大致持平(形成水平的支撐線)、高點愈來愈低,波動範圍往下緣收斂。傳統上視為賣壓逐步增加、持續測試同一個支撐,收盤跌破下緣後較常往下。',
    limitation: `「傳統上偏空」只是統計上的傾向,不是保證;跌破前仍可能向上突破上緣。邊線只由最近 4 個轉折點拉出。${COMMON_LIMIT}`,
    basis: `${COMMON_BASIS}${ZZ};取最近 4 個高低交替的轉折點,兩個低點價差 ≤ ${pct(CP.flatTolerance)}(視為水平)且高點下降超過 ${pct(CP.slopeMinChange)};跨度至少 ${CP.triMinSpan} 根、最後轉折距今不超過 ${CP.triMaxAge} 根、兩邊線在未來交會;收盤超出上緣或下緣視為突破(方向以突破的那一邊為準)。`,
  },
};
