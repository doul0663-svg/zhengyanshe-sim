/**
 * 籌碼面訊號的說明文案(集中放這裡,方便幹部修改教學內容)。{n} 會被替換為天數。
 * 只描述資金流向與狀態,不使用買賣指令用語,且每則都要附上限制。
 */
export interface ChipsText {
  name: string;
  explanation: string;
  limitation: string;
}

export const CHIPS_SIGNAL_TEXTS: Record<string, ChipsText> = {
  foreign_buy_streak: {
    name: '外資連買 {n} 日',
    explanation: '外資已連續 {n} 個交易日買超這檔股票,代表外資資金持續流入。',
    limitation: '買賣超只反映資金流向,不代表外資看好;指數成分調整、被動型基金的申購贖回也會造成買超。外資對大型股的影響比對中小型股大。',
  },
  foreign_sell_streak: {
    name: '外資連賣 {n} 日',
    explanation: '外資已連續 {n} 個交易日賣超這檔股票,代表外資資金持續流出。',
    limitation: '賣超可能只是資金調節或指數成分調整,不一定看壞基本面;外資對大型股的影響比對中小型股大。',
  },
  trust_buy_streak: {
    name: '投信連買 {n} 日',
    explanation: '投信已連續 {n} 個交易日買超,代表國內基金持續建立部位。投信對中小型股的股價影響通常比大型權值股明顯。',
    limitation: '投信買超有時受季底作帳、基金申購贖回影響,不一定是看好基本面;大型權值股中投信的比重很小。',
  },
  trust_sell_streak: {
    name: '投信連賣 {n} 日',
    explanation: '投信已連續 {n} 個交易日賣超,代表國內基金持續降低部位。投信對中小型股的股價影響通常比大型權值股明顯。',
    limitation: '投信賣超可能是基金贖回或獲利了結,不一定是看壞基本面;大型權值股中投信的比重很小。',
  },
  sync_buy: {
    name: '外資與投信同步買超',
    explanation: '外資與投信在同一天都買超,代表兩種不同性質的法人同時增加部位,籌碼面偏多。',
    limitation: '單日同步買超可能只是巧合,需看是否連續多日;大型股的外資買超量通常遠大於投信,兩者力道不對等。',
  },
  margin_up_price_down: {
    name: '融資增加、股價下跌',
    explanation: '近 5 個交易日融資餘額增加超過 5%,同期股價卻下跌超過 3%。代表散戶在下跌中持續借錢增加持股,籌碼容易鬆動(俗稱接刀)。',
    limitation: '融資增加也可能來自資金較雄厚的投資人;若融資餘額很小,5% 的變化意義不大。',
  },
  short_ratio_high: {
    name: '券資比偏高',
    explanation: '券資比(融券餘額 ÷ 融資餘額)超過 30%,代表放空的部位相對融資偏多。',
    limitation: '券資比高可能醞釀軋空行情(空方被迫回補而推升股價),也可能代表市場真的看空,方向要看股價走勢與其他訊號;融資餘額很小時比例容易失真。',
  },
};

export const fillChipsText = (text: string, n?: number) => (n === undefined ? text : text.replaceAll('{n}', String(n)));
