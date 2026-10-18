/**
 * 技術訊號的說明文案。集中放在這裡,方便幹部修改教學內容。
 * {n} 會被替換為均線天數。
 * 原則:只描述「偏多/偏空/中性訊號」,不使用「買進」「賣出」等指令式字眼,
 * 且每則都要附上限制。
 */
export interface SignalText {
  name: string;
  explanation: string;
  limitation: string;
}

export const TECH_SIGNAL_TEXTS: Record<string, SignalText> = {
  ma_up: {
    name: '站上 {n} 日均線',
    explanation: '前一日收盤在 {n} 日均線之下,今日收盤回到均線之上,代表近 {n} 日的平均成本被收復,短期價格轉強。',
    limitation: '盤整時價格常在均線上下來回穿越,容易出現假突破;需搭配成交量與均線方向一起看。',
  },
  ma_down: {
    name: '跌破 {n} 日均線',
    explanation: '前一日收盤在 {n} 日均線之上,今日收盤跌到均線之下,代表近 {n} 日的平均成本被跌破,短期價格轉弱。',
    limitation: '盤整時價格常在均線上下來回穿越,可能只是短暫洗盤;需搭配成交量與均線方向一起看。',
  },
  ma_bull_align: {
    name: '均線多頭排列',
    explanation: '5 日、10 日、20 日、60 日均線由上到下依序排列,表示短、中、長期趨勢方向一致向上。',
    limitation: '均線是落後指標,排列完成時漲幅可能已經不小;乖離過大時要留意回檔。',
  },
  ma_bear_align: {
    name: '均線空頭排列',
    explanation: '5 日、10 日、20 日、60 日均線由下到上依序排列,表示短、中、長期趨勢方向一致向下。',
    limitation: '均線是落後指標,排列完成時跌幅可能已深;股價偏離均線太遠時,常有反彈。',
  },
  macd_golden: {
    name: 'MACD 黃金交叉',
    explanation: 'DIF 由下往上穿越 DEA,代表短期動能轉強。若發生在 0 軸上方,表示整體趨勢本來就偏多,訊號較強。',
    limitation: 'MACD 反應較慢,且在盤整行情中會頻繁交叉,產生很多無效訊號。',
  },
  macd_death: {
    name: 'MACD 死亡交叉',
    explanation: 'DIF 由上往下穿越 DEA,代表短期動能轉弱。',
    limitation: 'MACD 反應較慢,在盤整行情中會頻繁交叉,不代表一定接著下跌。',
  },
  macd_hist_pos: {
    name: 'MACD 柱狀體翻正',
    explanation: '柱狀體(DIF − DEA)由負轉正,代表多方動能開始壓過空方。',
    limitation: '柱狀體在 0 軸附近容易反覆翻轉,單獨出現時可靠度較低。',
  },
  macd_hist_neg: {
    name: 'MACD 柱狀體翻負',
    explanation: '柱狀體(DIF − DEA)由正轉負,代表空方動能開始壓過多方。',
    limitation: '柱狀體在 0 軸附近容易反覆翻轉,單獨出現時可靠度較低。',
  },
  kd_golden: {
    name: 'KD 黃金交叉',
    explanation: 'K 值由下往上穿越 D 值,代表短期買盤力道轉強。若發生在 20 以下的超賣區,訊號較強。',
    limitation: 'KD 在強勢上漲時會長時間鈍化在高檔,在盤整時才比較有效;趨勢明顯時交叉常失準。',
  },
  kd_death: {
    name: 'KD 死亡交叉',
    explanation: 'K 值由上往下穿越 D 值,代表短期買盤力道轉弱。若發生在 80 以上的超買區,訊號較強。',
    limitation: 'KD 在強勢上漲時會長時間鈍化在高檔,高檔死亡交叉不一定接著下跌。',
  },
  kd_blunt_high: {
    name: 'KD 高檔鈍化 {n} 日',
    explanation: 'K 值已連續 {n} 日停在 80 以上(高檔鈍化)。強勢上漲時 K 值會黏在高檔不下來,此時「超買」不再代表要反轉,KD 暫時失去判斷高點的功能,宜改看趨勢與其他指標。',
    limitation: '鈍化本身不是轉弱訊號,強勢股可以鈍化很久;鈍化結束(K 值回到 80 以下並出現死亡交叉)才比較像轉弱的警訊。連續 3 日的門檻是常見說法,沒有公定標準。',
  },
  kd_blunt_low: {
    name: 'KD 低檔鈍化 {n} 日',
    explanation: 'K 值已連續 {n} 日停在 20 以下(低檔鈍化)。弱勢下跌時 K 值會黏在低檔不起來,此時「超賣」不再代表要反彈,KD 暫時失去判斷低點的功能,宜改看趨勢與其他指標。',
    limitation: '鈍化本身不是轉強訊號,弱勢股可以鈍化很久;鈍化結束(K 值回到 20 以上並出現黃金交叉)才比較像轉強的警訊。連續 3 日的門檻是常見說法,沒有公定標準。',
  },
  kd_overbought: {
    name: 'KD 超買區',
    explanation: 'K 值高於 80,表示近 9 日收盤相對偏高,短線可能過熱。',
    limitation: '超買不等於反轉。強勢股可以長時間停在超買區,不能單獨視為轉弱訊號。',
  },
  kd_oversold: {
    name: 'KD 超賣區',
    explanation: 'K 值低於 20,表示近 9 日收盤相對偏低,短線可能超跌。',
    limitation: '超賣不等於反轉。弱勢股可以持續在超賣區下跌,不能單獨視為轉強訊號。',
  },
  bb_break_up: {
    name: '突破布林通道上軌',
    explanation: '收盤價高於布林通道上軌(20 日均線 + 2 倍標準差),代表價格相對近期波動明顯偏強。',
    limitation: '也可能是短線過熱,隨後回到通道內;強勢行情中價格可沿著上軌連續上行,兩種情況要靠其他訊號區分。',
  },
  bb_break_down: {
    name: '跌破布林通道下軌',
    explanation: '收盤價低於布林通道下軌(20 日均線 − 2 倍標準差),代表價格相對近期波動明顯偏弱。',
    limitation: '也可能是短線超賣,隨後反彈回通道內;弱勢行情中價格可沿著下軌連續下行,要靠其他訊號區分。',
  },
  bb_squeeze: {
    name: '布林通道收窄',
    explanation: '通道寬度處於近 120 個交易日最窄的 10%,表示近期波動縮小,常出現在大波動之前。',
    limitation: '收窄只說明「可能即將變盤」,不告訴你方向;需等價格實際突破後再判斷。',
  },
  rsi_overbought: {
    name: 'RSI 超買',
    explanation: 'RSI(14)高於 70,表示近 14 日上漲力道相對偏強,短線可能過熱。',
    limitation: '強勢趨勢中 RSI 可長時間維持在 70 以上,超買不單獨代表反轉。',
  },
  rsi_oversold: {
    name: 'RSI 超賣',
    explanation: 'RSI(14)低於 30,表示近 14 日下跌力道相對偏強,短線可能超跌。',
    limitation: '弱勢趨勢中 RSI 可長時間維持在 30 以下,超賣不單獨代表反彈。',
  },
  vol_up_price_up: {
    name: '量增價漲',
    explanation: '成交量超過前 5 日均量的 1.5 倍,且當日收紅(收盤高於開盤),代表有買盤積極進場。',
    limitation: '高檔爆量收紅也可能是主力出貨前的拉抬;需看股價所處的位置與後續幾日是否延續。',
  },
  vol_up_price_down: {
    name: '量增價跌',
    explanation: '成交量超過前 5 日均量的 1.5 倍,且當日收黑(收盤低於開盤),代表有賣壓明顯出籠。',
    limitation: '低檔爆量收黑有時是恐慌殺盤的尾聲;需看股價所處的位置與後續幾日是否延續。',
  },
};

export const fillText = (text: string, n?: number) => (n === undefined ? text : text.replaceAll('{n}', String(n)));
