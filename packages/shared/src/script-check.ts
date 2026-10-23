/**
 * 檢查文字是不是混進簡體中文。只用「簡體獨有、繁體不會這樣寫」的常見字做判斷,避免把正常繁體字誤判;
 * 簡體字數量超過 6 個,且超過繁體對應字的 15%,才算簡體。
 */
const SIMPLIFIED = '这个们为与数据价买卖资别样东开关长电发车产业经济务动现实认质总时来说对点应该还从体态势层页转强弱资线涨跌级红绿图报势预测观察两条间题围续连额险较异结构';
const TRADITIONAL = '這個們為與數據價買賣資別樣東開關長電發車產業經濟務動現實認質總時來說對點應該還從體態勢層頁轉強弱資線漲跌級紅綠圖報勢預測觀察兩條間題圍續連額險較異結構';

export function looksSimplified(text: string): boolean {
  let s = 0;
  let t = 0;
  for (const ch of text) {
    if (SIMPLIFIED.includes(ch) && !TRADITIONAL.includes(ch)) s++;
    else if (TRADITIONAL.includes(ch) && !SIMPLIFIED.includes(ch)) t++;
  }
  return s > 6 && s > t * 0.15;
}
