/**
 * K 線型態的說明文案(集中放這裡,方便幹部修改教學內容)。
 * 只描述型態與其傳統解讀,不使用買賣指令用語;每則都要提醒:單一 K 線型態準確度有限,需搭配趨勢、成交量與其他訊號。
 */
export interface PatternText {
  name: string;
  explanation: string;
  limitation: string;
  /** 判斷依據:說明這個型態的條件參考哪個來源、本專案加了什麼 */
  basis: string;
}

const COMMON_LIMIT = '單一 K 線型態準確度有限,需搭配趨勢、成交量與其他訊號一起判斷。';

export const PATTERN_TEXTS: Record<string, PatternText> = {
  hammer: {
    name: '錘子線',
    explanation: '下跌趨勢中出現下影線很長、實體很小、幾乎沒有上影線的 K 線。盤中雖被賣壓打低,收盤前買盤把價格拉回,傳統上視為下跌動能可能減弱。',
    limitation: `需要隔日收盤確認(收紅、站上錘子線實體)才較可靠;下跌趨勢強勁時常失效。${COMMON_LIMIT}`,
    basis: '形狀參考 TA-Lib CDLHAMMER:實體小於前 10 根平均實體、下影線長於實體、上影線極短(小於前 10 根平均全距的 10%)。TA-Lib 不看趨勢,本專案加上「出現在下跌趨勢之後」以區分上吊線。',
  },
  hanging_man: {
    name: '上吊線',
    explanation: '上漲趨勢中出現形狀和錘子線相同的 K 線(長下影、小實體)。盤中出現明顯賣壓,雖然收盤被拉回,傳統上視為上漲動能可能轉弱。',
    limitation: `形狀看起來偏多,是否為轉弱訊號完全取決於它出現在上漲之後,且需隔日收黑確認。${COMMON_LIMIT}`,
    basis: '形狀參考 TA-Lib CDLHANGINGMAN(與錘子線相同的形狀)。TA-Lib 用「實體靠近前一根高點」暗示位置,本專案改用明確的上漲趨勢條件。',
  },
  inverted_hammer: {
    name: '倒錘線',
    explanation: '下跌趨勢中出現上影線很長、實體很小、幾乎沒有下影線,且整體跳空開低的 K 線。盤中買盤曾大幅推升價格,傳統上視為賣壓可能減輕。',
    limitation: `買盤雖然試探,但收盤仍回落,需隔日向上確認才有意義。${COMMON_LIMIT}`,
    basis: '參考 TA-Lib CDLINVERTEDHAMMER:實體小於前 10 根平均實體、上影線長於實體、下影線極短,且實體整體跳空低於前一根實體。本專案另加「下跌趨勢之後」。',
  },
  shooting_star: {
    name: '流星線',
    explanation: '上漲趨勢中出現長上影、小實體,且整體跳空開高的 K 線。盤中曾大漲卻被賣壓壓回,傳統上視為上漲動能可能轉弱。',
    limitation: `需隔日收黑或跌破流星線低點確認;強勢多頭中常見假訊號。${COMMON_LIMIT}`,
    basis: '參考 TA-Lib CDLSHOOTINGSTAR:實體小、上影線長、下影線極短,且實體整體跳空高於前一根實體。本專案另加「上漲趨勢之後」。',
  },
  doji: {
    name: '十字線',
    explanation: '開盤價與收盤價幾乎相同(實體不到近 10 日平均全距的 10%),代表多空力道僵持、市場猶豫。出現在長期上漲或下跌的末端時,傳統上提示趨勢可能轉折。',
    limitation: `十字線本身沒有方向,只說明猶豫;方向要看前後的 K 線。${COMMON_LIMIT}`,
    basis: '參考 TA-Lib CDLDOJI:實體 ≤ 前 10 根平均全距的 10%。出現在趨勢中時強度較高(本專案加)。',
  },
  long_red: {
    name: '長紅 K',
    explanation: '收盤高於開盤,實體明顯大於近 10 日的平均實體,上下影線都偏短,代表買盤全天佔上風。',
    limitation: `若出現在大漲之後,可能是追價買盤的末段;需看成交量是否同步放大。${COMMON_LIMIT}`,
    basis: '參考 TA-Lib CDLLONGLINE:實體大於前 10 根平均實體,且上下影線都短於前 10 根平均影線;實體超過平均的 3 倍視為特別長(強度 3)。本專案依收盤高低分成長紅與長黑。',
  },
  long_black: {
    name: '長黑 K',
    explanation: '收盤低於開盤,實體明顯大於近 10 日的平均實體,上下影線都偏短,代表賣壓全天佔上風。',
    limitation: `若出現在大跌之後,可能是恐慌殺盤的尾聲;需看成交量與隔日走勢。${COMMON_LIMIT}`,
    basis: '參考 TA-Lib CDLLONGLINE:實體大於前 10 根平均實體,且上下影線都短於前 10 根平均影線;實體超過平均的 3 倍視為特別長(強度 3)。本專案依收盤高低分成長紅與長黑。',
  },
  bull_engulf: {
    name: '多頭吞噬',
    explanation: '前一日收黑,今日收紅,且今日的實體包住前一日的實體,代表買盤一舉吃掉前一日的賣壓。出現在下跌之後意義較大。',
    limitation: `若出現在盤整區或沒有明顯下跌之後,參考價值低。${COMMON_LIMIT}`,
    basis: '參考 TA-Lib CDLENGULFING:今日收紅、前一日收黑,且今日實體包覆前一日實體(一端可相等)。TA-Lib 不看趨勢;本專案在下跌趨勢之後給較高強度。',
  },
  bear_engulf: {
    name: '空頭吞噬',
    explanation: '前一日收紅,今日收黑,且今日的實體包住前一日的實體,代表賣壓一舉吃掉前一日的買盤。出現在上漲之後意義較大。',
    limitation: `若出現在盤整區或沒有明顯上漲之後,參考價值低。${COMMON_LIMIT}`,
    basis: '參考 TA-Lib CDLENGULFING:今日收黑、前一日收紅,且今日實體包覆前一日實體(一端可相等)。TA-Lib 不看趨勢;本專案在上漲趨勢之後給較高強度。',
  },
  morning_star: {
    name: '晨星',
    explanation: '三根 K 線組合:先一根長黑,接著一根跳空向下的小實體(多空猶豫),最後一根收紅且收盤明顯回升進第一根黑 K 的實體(超過其 30%),傳統上視為下跌趨勢可能反轉向上。',
    limitation: `三根 K 線的條件嚴格,出現次數少;跳空缺口也常在盤整時被回補。${COMMON_LIMIT}`,
    basis: '參考 TA-Lib CDLMORNINGSTAR:第一根長黑(實體大於前 10 根平均)、第二根小實體且整體跳空低於第一根實體、第三根收紅且收盤回升超過第一根實體的 30%(TA-Lib 預設值)。',
  },
  evening_star: {
    name: '夜星',
    explanation: '三根 K 線組合:先一根長紅,接著一根跳空向上的小實體(多空猶豫),最後一根收黑且收盤明顯跌回第一根紅 K 的實體(超過其 30%),傳統上視為上漲趨勢可能反轉向下。',
    limitation: `三根 K 線的條件嚴格,出現次數少;強勢多頭中的跳空常被後續走勢吞沒。${COMMON_LIMIT}`,
    basis: '參考 TA-Lib CDLEVENINGSTAR:第一根長紅、第二根小實體且整體跳空高於第一根實體、第三根收黑且收盤跌回第一根實體的 30% 以上(TA-Lib 預設值)。',
  },
};
