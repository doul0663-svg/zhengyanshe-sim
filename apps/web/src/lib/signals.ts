/**
 * 技術分析練習區用的訊號偵測。網站（出題）與統計腳本（scripts/signal-stats.mjs，用 tsx 執行）共用同一份定義。
 * K 線型態與價格形態直接沿用個股頁的辨識程式（@zys/shared），練習題和個股頁的判斷標準才會一致。
 * 每個訊號只看「當天以前」的資料，不偷看未來。
 */
import { bollinger, detectChartPatterns, detectPatternsAt, macd, type Bar as SBar, type ChartPattern } from '@zys/shared';

export type Bar = { o: number; h: number; l: number; c: number; v: number };

export type SignalId =
  | 'gc' | 'dc' | 'ma20up' | 'ma20down' | 'bullalign'
  | 'breakout' | 'breakdown'
  | 'volburst' | 'volblack'
  | 'kdlow' | 'kdhigh'
  | 'rsilow' | 'rsihigh'
  | 'macdpos' | 'macdneg'
  | 'bolllow' | 'bollhigh'
  | 'hammer' | 'hanging' | 'invhammer' | 'shootstar' | 'bullengulf' | 'bearengulf' | 'mstar' | 'estar'
  | 'wbottom' | 'mtop' | 'hsbottom' | 'hstop' | 'triup' | 'tridown';

/** 圖上要畫什麼輔助：均線、四條均線、KD、RSI、MACD、布林通道、成交量、前 20 天高低點、只看 K 線、價格形態的線 */
export type Show = 'ma' | 'ma4' | 'kd' | 'rsi' | 'macd' | 'boll' | 'vol' | 'hl' | 'candle' | 'cp';

export type Topic = '均線' | '支撐壓力' | '量價' | 'KD' | 'RSI' | 'MACD' | '布林通道' | 'K 線型態' | '價格形態';
export const TOPICS: Topic[] = ['均線', '支撐壓力', '量價', 'KD', 'RSI', 'MACD', '布林通道', 'K 線型態', '價格形態'];

export type SignalDef = {
  id: SignalId;
  name: string;
  topic: Topic;
  /** 一般人認為這個訊號是偏漲（true）還是偏跌（false） */
  bullish: boolean;
  show: Show;
  /** 訊號由幾根 K 棒組成（組合 K 線型態是 2～3 根），畫藍色區塊用 */
  span?: number;
  /** 對應的課程 id（/learn?l=…），答完可以回去複習 */
  lesson: string;
  what: string;
  /** 這個訊號常見的騙線與可以提早看出的破綻 */
  trap: string;
};

export const SIGNALS: SignalDef[] = [
  // 均線
  { id: 'gc', topic: '均線', lesson: 'ma', name: '黃金交叉（5 日線向上穿過 20 日線）', bullish: true, show: 'ma', what: '短期平均成本超過中期平均成本，代表最近買的人比較願意出高價。', trap: '盤整時均線糾結，常常交叉完馬上又死亡交叉。交叉時 20 日線還在往下彎、或股價離前波高點很近，失敗機率比較高。' },
  { id: 'dc', topic: '均線', lesson: 'ma', name: '死亡交叉（5 日線向下跌破 20 日線）', bullish: false, show: 'ma', what: '短期平均成本跌破中期平均成本，代表最近賣的人比較急。', trap: '多頭回檔時也常出現死亡交叉，隨後又漲回去。20 日線仍在往上、或股價剛好跌到前波低點附近時，跌勢常常不會延續。' },
  { id: 'ma20up', topic: '均線', lesson: 'ma', name: '收盤站上 20 日線', bullish: true, show: 'ma', what: '股價回到最近一個月的平均成本之上，這一個月買進的人平均來說轉為賺錢。', trap: '20 日線本身還在往下彎時，站上去常常只是反彈，幾天後又跌回線下。站上當天量縮、或只高出線一點點，都不夠可靠。' },
  { id: 'ma20down', topic: '均線', lesson: 'ma', name: '收盤跌破 20 日線', bullish: false, show: 'ma', what: '股價跌到最近一個月的平均成本之下，這一個月買進的人平均來說轉為虧錢。', trap: '多頭走勢裡，跌破 20 日線常是正常回檔，一兩天就站回。20 日線還在往上、跌破幅度很小時，不必急著當成轉弱。' },
  { id: 'bullalign', topic: '均線', lesson: 'ma', name: '均線多頭排列（5 > 10 > 20 > 60 日線）', bullish: true, show: 'ma4', what: '短、中、長期的平均成本由上到下排好，代表不論什麼時候買進的人都在賺錢，趨勢一致向上。', trap: '多頭排列出現時，股價通常已經漲了一段，離 60 日線很遠的話，追高後遇到回檔很容易被洗出場。它說明「現在是多頭」，不保證「接下來還會漲」。' },
  // 支撐壓力
  { id: 'breakout', topic: '支撐壓力', lesson: 'p-sr', name: '突破前 20 天最高價', bullish: true, show: 'hl', what: '收盤站上最近一個月的最高點，代表之前在高點套牢的人都解套了，上方賣壓變少。', trap: '突破當天成交量沒有放大、或只是盤中突破收盤又縮回去，很容易是假突破。大盤同時在跌時也比較難站穩。' },
  { id: 'breakdown', topic: '支撐壓力', lesson: 'p-sr', name: '跌破前 20 天最低價', bullish: false, show: 'hl', what: '收盤跌破最近一個月的最低點，代表買在這一個月的人全部虧錢，可能引發停損賣壓。', trap: '跌破後很快站回原本的區間（假跌破），常是有人趁恐慌低接。跌破時量縮、或已經連跌很多天，反彈機率會提高。' },
  // 量價
  { id: 'volburst', topic: '量價', lesson: 'volume', name: '爆量長紅（量是 20 日均量 2 倍以上、漲超過 3%）', bullish: true, show: 'vol', what: '大量資金在同一天積極買進，常伴隨消息或法人進場。', trap: '在連漲一大段之後的爆量長紅，可能是主力趁利多出貨；隔天如果開高走低、跌破長紅的一半，就要小心。' },
  { id: 'volblack', topic: '量價', lesson: 'volume', name: '爆量長黑（量是 20 日均量 2 倍以上、跌超過 3%）', bullish: false, show: 'vol', what: '大量賣壓在同一天湧出，常伴隨利空消息或法人賣出。', trap: '連跌一大段之後的爆量長黑，有時是最後一批人恐慌殺出（俗稱「量先價行」的底部量），之後反而止跌。位置比量大小更重要。' },
  // KD
  { id: 'kdlow', topic: 'KD', lesson: 'kd', name: 'KD 在 25 以下黃金交叉', bullish: true, show: 'kd', what: 'K 值在低檔由下往上穿過 D 值，代表短線跌勢開始放緩。', trap: '空頭走勢裡 KD 會在低檔反覆交叉（低檔鈍化），每次交叉後只反彈一兩天又繼續跌。先看大方向（例如 20 日線是否往下）再看 KD。' },
  { id: 'kdhigh', topic: 'KD', lesson: 'kd', name: 'KD 在 75 以上死亡交叉', bullish: false, show: 'kd', what: 'K 值在高檔由上往下穿過 D 值，代表短線漲勢開始放緩。', trap: '強勢股的 KD 會在高檔鈍化，死亡交叉後只休息一兩天又繼續漲。20 日線還在往上時，高檔死叉常常只是短暫整理。' },
  // RSI
  { id: 'rsilow', topic: 'RSI', lesson: 'rsi', name: 'RSI 跌破 30（超賣）', bullish: true, show: 'rsi', what: '最近 14 天下跌的力道遠大於上漲，短線跌得很急。', trap: '「超賣」只代表跌得急，不代表跌完了。真正有壞消息的股票，RSI 可以在 30 以下待很久。' },
  { id: 'rsihigh', topic: 'RSI', lesson: 'rsi', name: 'RSI 突破 70（超買）', bullish: false, show: 'rsi', what: '最近 14 天上漲的力道遠大於下跌，短線漲得很急。', trap: '「超買」只代表漲得急，不代表漲完了。趨勢剛啟動的強勢股，RSI 常一突破 70 就待在上面好幾週，看到超買就放空很危險。' },
  // MACD
  { id: 'macdpos', topic: 'MACD', lesson: 'macd', name: 'MACD 柱狀體由負翻正', bullish: true, show: 'macd', what: '短期均線（12 日）與長期均線（26 日）的差距開始擴大，代表上漲動能轉強。', trap: 'MACD 用的是均線，反應比較慢，翻正時股價常已經從低點漲了一段。盤整時柱狀體在零附近反覆翻正翻負，訊號很多但沒有方向。' },
  { id: 'macdneg', topic: 'MACD', lesson: 'macd', name: 'MACD 柱狀體由正翻負', bullish: false, show: 'macd', what: '短期與長期均線的差距開始縮小，代表上漲動能轉弱。', trap: '多頭走勢裡的回檔也會讓柱狀體翻負，隨後又翻回正。翻負時 DIF 還在零軸上方，通常只是休息，不一定是轉空。' },
  // 布林通道
  { id: 'bolllow', topic: '布林通道', lesson: 'boll', name: '收盤跌破布林通道下軌', bullish: true, show: 'boll', what: '股價跌到「20 日平均減 2 個標準差」以下，以過去一個月來說是很少見的低價。', trap: '很多人把下軌當成「一定會彈回來」的地板，但真正的跌勢會讓股價沿著下軌一路往下走（貼著下軌走）。通道同時在變寬時，代表波動正在放大，不要急著接。' },
  { id: 'bollhigh', topic: '布林通道', lesson: 'boll', name: '收盤突破布林通道上軌', bullish: true, show: 'boll', what: '股價漲到「20 日平均加 2 個標準差」以上，代表這段漲勢力道很強。', trap: '有人當成強勢突破追進，也有人當成過熱放空，兩派都常被騙。突破後隔天就縮回通道內，常是短線高點；沿著上軌走的才是真正的強勢。' },
  // K 線型態（判斷標準與個股頁「型態」分頁相同）
  { id: 'hammer', topic: 'K 線型態', lesson: 'p-candle-single', name: '錘子線（下跌後出現長下影線）', bullish: true, show: 'candle', what: '盤中一度大跌，收盤前被買盤拉回，代表低檔有人願意承接。', trap: '只有一根 K 線的訊號很脆弱，隔天如果跌破錘子線的最低點，就代表低接的人也被套住了。最好等隔天收紅確認。' },
  { id: 'hanging', topic: 'K 線型態', lesson: 'p-candle-single', name: '上吊線（上漲後出現長下影線）', bullish: false, show: 'candle', what: '形狀和錘子線一樣，但出現在漲了一段之後，代表盤中曾有大量賣壓，多方開始不穩。', trap: '上吊線在強勢股很常見，多數只是盤中洗盤，隔天照樣上漲。要看到隔天收黑、跌破上吊線實體，才比較有意義。' },
  { id: 'invhammer', topic: 'K 線型態', lesson: 'p-candle-single', name: '倒錘線（下跌後出現長上影線）', bullish: true, show: 'candle', what: '下跌後盤中曾經大漲，雖然收盤又被壓回，但代表買方開始試著反攻。', trap: '長上影線本身代表上方有賣壓，下跌趨勢中的倒錘線常常只是一次失敗的反彈。需要隔天開高、收在倒錘線之上才算確認。' },
  { id: 'shootstar', topic: 'K 線型態', lesson: 'p-candle-single', name: '流星線（上漲後出現長上影線）', bullish: false, show: 'candle', what: '上漲後盤中衝高，收盤卻被賣回接近開盤，代表高檔賣壓很重。', trap: '強勢股盤中衝高回落很常見，隔天如果直接越過流星線的高點，看空的人反而被軋。等隔天收黑確認比較穩。' },
  { id: 'bullengulf', topic: 'K 線型態', lesson: 'p-candle-combo', span: 2, name: '多頭吞噬（紅 K 實體完全包住前一根黑 K）', bullish: true, show: 'candle', what: '今天的漲幅把昨天的跌幅整個吃掉，代表多方力道一天之內反轉。', trap: '出現在盤整區間中間的吞噬沒有太大意義，在明顯下跌之後、靠近支撐時才比較值得注意。成交量沒有放大的吞噬也比較弱。' },
  { id: 'bearengulf', topic: 'K 線型態', lesson: 'p-candle-combo', span: 2, name: '空頭吞噬（黑 K 實體完全包住前一根紅 K）', bullish: false, show: 'candle', what: '今天的跌幅把昨天的漲幅整個吃掉，代表空方力道一天之內反轉。', trap: '多頭走勢中的空頭吞噬常常只是一天的獲利了結，隔天又漲回來。出現在大漲一段之後、而且量大，才比較像真的反轉。' },
  { id: 'mstar', topic: 'K 線型態', lesson: 'p-candle-combo', span: 3, name: '晨星（長黑 → 小實體 → 長紅）', bullish: true, show: 'candle', what: '三天內從大跌、猶豫到大漲，代表賣壓用盡、買方接手。', trap: '晨星出現時，第三根長紅已經漲了不少，追進的成本不低。如果之後跌破中間那根小 K 的低點，型態就失敗了。' },
  { id: 'estar', topic: 'K 線型態', lesson: 'p-candle-combo', span: 3, name: '夜星（長紅 → 小實體 → 長黑）', bullish: false, show: 'candle', what: '三天內從大漲、猶豫到大跌，代表買盤用盡、賣方接手。', trap: '在多頭趨勢很強的時候，夜星之後常常只是整理幾天，又創新高。要搭配是否跌破重要均線或支撐來判斷。' },
  // 價格形態（判斷標準與個股頁「價格形態」分頁相同，以突破或跌破頸線那天當作訊號日）
  { id: 'wbottom', topic: '價格形態', lesson: 'p-double', show: 'cp', name: 'W 底突破頸線', bullish: true, what: '股價兩次跌到差不多的低點都止跌，最後漲過中間反彈的高點（頸線），代表低檔有穩定的買盤。', trap: '突破頸線時量沒有放大、或很快又跌回頸線下方，是常見的假突破。兩個底的時間太近（幾天內）的 W 底，可靠度也比較低。' },
  { id: 'mtop', topic: '價格形態', lesson: 'p-double', show: 'cp', name: 'M 頭跌破頸線', bullish: false, what: '股價兩次漲到差不多的高點都漲不上去，最後跌破中間回檔的低點（頸線），代表高檔賣壓很重。', trap: '跌破頸線後很快站回，常是洗盤。跌破時量縮、大盤在漲，型態失敗的機率會提高。' },
  { id: 'hsbottom', topic: '價格形態', lesson: 'p-hs', show: 'cp', name: '頭肩底突破頸線', bullish: true, what: '三次探底，中間那次最低（頭），左右兩次較高（肩），最後突破頸線，代表跌勢結束、買方取得主導。', trap: '頭肩底是「事後看很清楚」的形態，形成過程中很難確定。突破後常會回測頸線，回測時跌破就是失敗。' },
  { id: 'hstop', topic: '價格形態', lesson: 'p-hs', show: 'cp', name: '頭肩頂跌破頸線', bullish: false, what: '三次衝高，中間那次最高（頭），左右兩次較低（肩），最後跌破頸線，代表漲勢結束、賣方取得主導。', trap: '跌破頸線後常會反彈回測頸線。有些人看到右肩就提早放空，結果右肩變成新的上漲起點。' },
  { id: 'triup', topic: '價格形態', lesson: 'p-triangle', show: 'cp', name: '三角收斂向上突破', bullish: true, what: '高點越來越低、低點越來越高，波動越縮越小，最後往上突破上緣。', trap: '三角收斂突破後的方向很難預測，向上突破後又跌回三角形內、改成往下跌的情況很常見。突破當天的量是重要線索。' },
  { id: 'tridown', topic: '價格形態', lesson: 'p-triangle', show: 'cp', name: '三角收斂向下跌破', bullish: false, what: '波動越縮越小之後，往下跌破三角形下緣。', trap: '跌破後很快站回三角形內，常是假跌破。收斂的末端（越接近尖端）突破，可靠度越低。' },
];

export const SIGNAL_BY_ID = Object.fromEntries(SIGNALS.map((s) => [s.id, s])) as Record<SignalId, SignalDef>;

export const HORIZON = 10; // 看訊號出現後第 10 個交易日的漲跌

const smaAt = (c: number[], i: number, n: number) => {
  if (i < n - 1) return null;
  let s = 0;
  for (let k = i - n + 1; k <= i; k++) s += c[k]!;
  return s / n;
};

export function maSeries(c: number[], n: number): (number | null)[] {
  return c.map((_, i) => smaAt(c, i, n));
}

export function kdSeries(b: Bar[], n = 9) {
  const K: number[] = [];
  const D: number[] = [];
  for (let i = 0; i < b.length; i++) {
    let hi = -Infinity;
    let lo = Infinity;
    for (let k = Math.max(0, i - n + 1); k <= i; k++) {
      hi = Math.max(hi, b[k]!.h);
      lo = Math.min(lo, b[k]!.l);
    }
    const rsv = hi === lo ? 50 : ((b[i]!.c - lo) / (hi - lo)) * 100;
    const k = (i === 0 ? 50 : K[i - 1]!) * (2 / 3) + rsv / 3;
    K.push(k);
    D.push((i === 0 ? 50 : D[i - 1]!) * (2 / 3) + k / 3);
  }
  return { K, D };
}

export function rsiSeries(c: number[], n = 14): (number | null)[] {
  let g = 0;
  let l = 0;
  return c.map((v, i) => {
    if (i === 0) return null;
    const d = v - c[i - 1]!;
    if (i <= n) {
      g += Math.max(d, 0) / n;
      l += Math.max(-d, 0) / n;
      return i === n ? 100 - 100 / (1 + g / (l || 1e-9)) : null;
    }
    g = (g * (n - 1) + Math.max(d, 0)) / n;
    l = (l * (n - 1) + Math.max(-d, 0)) / n;
    return 100 - 100 / (1 + g / (l || 1e-9));
  });
}

export const macdSeries = (c: number[]) => macd(c);
export const bollSeries = (c: number[]) => bollinger(c);

/** 前 n 天（不含當天）的最高價、最低價 */
export function prevHL(b: Bar[], i: number, n = 20) {
  let hi = -Infinity;
  let lo = Infinity;
  for (let k = Math.max(0, i - n); k < i; k++) {
    hi = Math.max(hi, b[k]!.h);
    lo = Math.min(lo, b[k]!.l);
  }
  return { hi, lo };
}

const toShared = (b: Bar[]): SBar[] => b.map((x, i) => ({ date: String(i), open: x.o, high: x.h, low: x.l, close: x.c, volume: x.v }));

const CANDLE_MAP: Record<string, SignalId> = {
  hammer: 'hammer', hanging_man: 'hanging', inverted_hammer: 'invhammer', shooting_star: 'shootstar',
  bull_engulf: 'bullengulf', bear_engulf: 'bearengulf', morning_star: 'mstar', evening_star: 'estar',
};

function cpId(p: ChartPattern): SignalId | null {
  if (p.key === 'double_bottom') return 'wbottom';
  if (p.key === 'double_top') return 'mtop';
  if (p.key === 'hs_bottom') return 'hsbottom';
  if (p.key === 'hs_top') return 'hstop';
  if (p.direction === '偏多') return 'triup';
  if (p.direction === '偏空') return 'tridown';
  return null;
}

export type Found = { hits: Record<SignalId, number[]>; /** 價格形態：突破日 → 形態的點與線（出題時畫圖用） */ cp: Map<number, ChartPattern> };

/** 找出每一天出現了哪些訊號。前 30 天資料不夠，不算。 */
export function findSignals(b: Bar[]): Found {
  const c = b.map((x) => x.c);
  const m5 = maSeries(c, 5);
  const m10 = maSeries(c, 10);
  const m20 = maSeries(c, 20);
  const m60 = maSeries(c, 60);
  const { K, D } = kdSeries(b);
  const r = rsiSeries(c);
  const { hist } = macd(c);
  const bb = bollinger(c);
  const hits = Object.fromEntries(SIGNALS.map((s) => [s.id, []])) as unknown as Record<SignalId, number[]>;
  const sb = toShared(b);
  const sm20 = maSeries(c, 20);
  const aligned = (i: number) => m5[i] !== null && m10[i] !== null && m20[i] !== null && m60[i] !== null && m5[i]! > m10[i]! && m10[i]! > m20[i]! && m20[i]! > m60[i]!;
  for (let i = 30; i < b.length; i++) {
    const a0 = m5[i - 1]!;
    const a1 = m5[i]!;
    const b0 = m20[i - 1]!;
    const b1 = m20[i]!;
    if (a0 !== null && a1 !== null && b0 !== null && b1 !== null) {
      if (a0 <= b0 && a1 > b1) hits.gc.push(i);
      if (a0 >= b0 && a1 < b1) hits.dc.push(i);
      if (c[i - 1]! <= b0 && c[i]! > b1) hits.ma20up.push(i);
      if (c[i - 1]! >= b0 && c[i]! < b1) hits.ma20down.push(i);
    }
    if (i >= 61 && aligned(i) && !aligned(i - 1)) hits.bullalign.push(i);
    const now = prevHL(b, i);
    const before = prevHL(b, i - 1);
    if (b[i]!.c > now.hi && b[i - 1]!.c <= before.hi) hits.breakout.push(i);
    if (b[i]!.c < now.lo && b[i - 1]!.c >= before.lo) hits.breakdown.push(i);
    if (K[i - 1]! <= D[i - 1]! && K[i]! > D[i]! && K[i]! < 25) hits.kdlow.push(i);
    if (K[i - 1]! >= D[i - 1]! && K[i]! < D[i]! && K[i]! > 75) hits.kdhigh.push(i);
    const r0 = r[i - 1]!;
    const r1 = r[i]!;
    if (r0 !== null && r1 !== null && r0 >= 30 && r1 < 30) hits.rsilow.push(i);
    if (r0 !== null && r1 !== null && r0 <= 70 && r1 > 70) hits.rsihigh.push(i);
    const h0 = hist[i - 1];
    const h1 = hist[i];
    if (h0 != null && h1 != null && h0 <= 0 && h1 > 0) hits.macdpos.push(i);
    if (h0 != null && h1 != null && h0 >= 0 && h1 < 0) hits.macdneg.push(i);
    const lo0 = bb.lower[i - 1];
    const lo1 = bb.lower[i];
    const up0 = bb.upper[i - 1];
    const up1 = bb.upper[i];
    if (lo0 != null && lo1 != null && c[i - 1]! >= lo0 && c[i]! < lo1) hits.bolllow.push(i);
    if (up0 != null && up1 != null && c[i - 1]! <= up0 && c[i]! > up1) hits.bollhigh.push(i);
    let vs = 0;
    for (let k = i - 20; k < i; k++) vs += b[k]!.v;
    const chg = b[i]!.c / b[i - 1]!.c - 1;
    if (b[i]!.v > (vs / 20) * 2 && b[i]!.c > b[i]!.o && chg > 0.03) hits.volburst.push(i);
    if (b[i]!.v > (vs / 20) * 2 && b[i]!.c < b[i]!.o && chg < -0.03) hits.volblack.push(i);
    for (const s of detectPatternsAt(sb, i, sm20)) {
      const id = CANDLE_MAP[s.key];
      if (!id) continue;
      // 練習題要「看得出來」：吞噬的那根實體至少是股價的 1.5%，被吞的那根也不能小到看不見
      if ((id === 'bullengulf' || id === 'bearengulf') && !(Math.abs(b[i]!.c - b[i]!.o) / c[i - 1]! >= 0.015 && Math.abs(b[i - 1]!.c - b[i - 1]!.o) / c[i - 1]! >= 0.004)) continue;
      hits[id].push(i);
    }
  }
  // 價格形態：每一天都只用「到當天為止」的資料找一次，當天剛好突破（跌破）的才算，保證不偷看未來。
  // （個股頁的辨識程式只看最近的形態，所以要一天一天往前推才找得到歷史上的形態）
  const cp = new Map<number, ChartPattern>();
  for (let end = 40; end < b.length; end++) {
    const p = detectChartPatterns(sb.slice(0, end + 1)).find((q) => q.breakoutIndex === end && cpId(q));
    if (!p) continue;
    hits[cpId(p)!].push(end);
    cp.set(end, p);
  }
  for (const id of Object.keys(hits) as SignalId[]) hits[id].sort((x, y) => x - y);
  return { hits, cp };
}

/** 單根 K 線的形狀分類（認圖題用）；不屬於明顯的五種就回傳 null */
export type CandleKind = '長紅 K' | '長黑 K' | '長下影線' | '長上影線' | '十字線';
export function candleKind(x: Bar, prevClose: number): CandleKind | null {
  const range = x.h - x.l;
  if (range <= 0 || range / prevClose < 0.025) return null; // 振幅太小的看不清楚
  const body = Math.abs(x.c - x.o);
  const lowerShadow = Math.min(x.o, x.c) - x.l;
  const upperShadow = x.h - Math.max(x.o, x.c);
  if (body / range < 0.1 && lowerShadow / range > 0.25 && upperShadow / range > 0.25) return '十字線';
  if (lowerShadow / range > 0.6 && upperShadow / range < 0.1 && body / range < 0.35) return '長下影線';
  if (upperShadow / range > 0.6 && lowerShadow / range < 0.1 && body / range < 0.35) return '長上影線';
  if (body / range > 0.8 && body / prevClose > 0.04) return x.c > x.o ? '長紅 K' : '長黑 K';
  return null;
}
