/**
 * 基本面訊號的說明文案(集中放這裡,方便幹部修改教學內容)。
 * {yoy} {month} {pe} {p20} {p80} 會被替換為實際數值。只描述狀態,不使用買賣指令用語,且每則都附上限制。
 */
export interface FundamentalText {
  name: string;
  explanation: string;
  limitation: string;
}

export const FUNDAMENTAL_SIGNAL_TEXTS: Record<string, FundamentalText> = {
  revenue_yoy_up: {
    name: '營收年增 {yoy}%',
    explanation: '{month} 的月營收比去年同月成長 {yoy}%,超過 20%,代表營運規模明顯擴大。',
    limitation: '單月營收容易受季節、大單認列時點與匯率影響;營收成長不等於獲利成長,仍要看毛利率與費用。去年同期基期很低時,年增率會被墊高。',
  },
  revenue_yoy_down: {
    name: '營收年減 {yoy}%',
    explanation: '{month} 的月營收比去年同月衰退 {yoy}%,衰退幅度超過 20%,代表營運規模明顯縮小。',
    limitation: '單月營收可能因認列時點、一次性大單或匯率造成大幅波動,需看連續幾個月的趨勢;去年同期基期很高時,年減率會被放大。',
  },
  revenue_growth_streak: {
    name: '營收連續 3 個月年增',
    explanation: '最近 3 個月的月營收年增率都大於 0,代表營收成長不是單月現象。',
    limitation: '連續成長但幅度很小時,可能只是通膨或價格因素;也要看成長是否來自本業、是否可持續。',
  },
  pe_low: {
    name: '本益比偏低(相對自身歷史)',
    explanation: '目前本益比 {pe} 倍,低於這檔股票過去一年本益比的 20% 百分位({p20} 倍),代表以自己的歷史來看,價格相對獲利偏低。',
    limitation: '本益比低可能是市場預期獲利將下滑(價值陷阱);只和自己過去比較,沒有考慮產業與景氣循環的位置;只有一年歷史,樣本很短。',
  },
  pe_high: {
    name: '本益比偏高(相對自身歷史)',
    explanation: '目前本益比 {pe} 倍,高於這檔股票過去一年本益比的 80% 百分位({p80} 倍),代表以自己的歷史來看,價格相對獲利偏高。',
    limitation: '本益比高可能是市場預期獲利大幅成長;景氣循環股在獲利低點時本益比常會暫時偏高;只有一年歷史,樣本很短。',
  },
};

export const TARGET_PRICE_DISCLAIMER = '此為依歷史本益比推算的模型數值,非任何機構之目標價,僅供教學參考。';
