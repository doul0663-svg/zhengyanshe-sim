/**
 * 技術分析練習區用的訊號偵測。網站（出題）與統計腳本（scratch/signal-stats.mjs）共用同一份定義，
 * 所以這個檔案不能 import 其他檔案，也只能用「拿掉型別就能跑」的寫法（Node 直接執行 .ts）。
 */

export type Bar = { o: number; h: number; l: number; c: number; v: number };
export type SignalId = 'gc' | 'dc' | 'breakout' | 'breakdown' | 'kdlow' | 'rsilow' | 'volburst';
export type Show = 'ma' | 'kd' | 'rsi' | 'vol' | 'hl';

export type SignalDef = {
  id: SignalId;
  name: string;
  /** 一般人認為這個訊號是偏漲（true）還是偏跌（false） */
  bullish: boolean;
  /** 圖上要畫什麼輔助：均線、KD、RSI、成交量、前 20 天高低點 */
  show: Show;
  what: string;
  /** 這個訊號常見的騙線與可以提早看出的破綻 */
  trap: string;
};

export const SIGNALS: SignalDef[] = [
  { id: 'gc', name: '黃金交叉（5 日線向上穿過 20 日線）', bullish: true, show: 'ma', what: '短期平均成本超過中期平均成本，代表最近買的人比較願意出高價。', trap: '盤整時均線糾結，常常交叉完馬上又死亡交叉。交叉時 20 日線還在往下彎、或股價離前波高點很近，失敗機率比較高。' },
  { id: 'dc', name: '死亡交叉（5 日線向下跌破 20 日線）', bullish: false, show: 'ma', what: '短期平均成本跌破中期平均成本，代表最近賣的人比較急。', trap: '多頭回檔時也常出現死亡交叉，隨後又漲回去。20 日線仍在往上、或股價剛好跌到前波低點附近時，跌勢常常不會延續。' },
  { id: 'breakout', name: '突破前 20 天最高價', bullish: true, show: 'hl', what: '收盤站上最近一個月的最高點，代表之前在高點套牢的人都解套了，上方賣壓變少。', trap: '突破當天成交量沒有放大、或只是盤中突破收盤又縮回去，很容易是假突破。大盤同時在跌時也比較難站穩。' },
  { id: 'breakdown', name: '跌破前 20 天最低價', bullish: false, show: 'hl', what: '收盤跌破最近一個月的最低點，代表買在這一個月的人全部虧錢，可能引發停損賣壓。', trap: '跌破後很快站回原本的區間（假跌破），常是有人趁恐慌低接。跌破時量縮、或已經連跌很多天，反彈機率會提高。' },
  { id: 'kdlow', name: 'KD 在 25 以下黃金交叉', bullish: true, show: 'kd', what: 'K 值在低檔由下往上穿過 D 值，代表短線跌勢開始放緩。', trap: '空頭走勢裡 KD 會在低檔反覆交叉（低檔鈍化），每次交叉後只反彈一兩天又繼續跌。先看大方向（例如 20 日線是否往下）再看 KD。' },
  { id: 'rsilow', name: 'RSI 跌破 30（超賣）', bullish: true, show: 'rsi', what: '最近 14 天下跌的力道遠大於上漲，短線跌得很急。', trap: '「超賣」只代表跌得急，不代表跌完了。真正有壞消息的股票，RSI 可以在 30 以下待很久。' },
  { id: 'volburst', name: '爆量長紅（量是 20 日均量 2 倍以上、漲超過 3%）', bullish: true, show: 'vol', what: '大量資金在同一天積極買進，常伴隨消息或法人進場。', trap: '在連漲一大段之後的爆量長紅，可能是主力趁利多出貨；隔天如果開高走低、跌破長紅的一半，就要小心。' },
];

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

/** 找出每一天出現了哪些訊號。回傳 { 訊號: 出現的索引陣列 }。前 30 天資料不夠，不算。 */
export function findSignals(b: Bar[]): Record<SignalId, number[]> {
  const c = b.map((x) => x.c);
  const m5 = maSeries(c, 5);
  const m20 = maSeries(c, 20);
  const { K, D } = kdSeries(b);
  const r = rsiSeries(c);
  const out: Record<SignalId, number[]> = { gc: [], dc: [], breakout: [], breakdown: [], kdlow: [], rsilow: [], volburst: [] };
  for (let i = 30; i < b.length; i++) {
    const a0 = m5[i - 1]!;
    const a1 = m5[i]!;
    const b0 = m20[i - 1]!;
    const b1 = m20[i]!;
    if (a0 !== null && a1 !== null && b0 !== null && b1 !== null) {
      if (a0 <= b0 && a1 > b1) out.gc.push(i);
      if (a0 >= b0 && a1 < b1) out.dc.push(i);
    }
    const now = prevHL(b, i);
    const before = prevHL(b, i - 1);
    if (b[i]!.c > now.hi && b[i - 1]!.c <= before.hi) out.breakout.push(i);
    if (b[i]!.c < now.lo && b[i - 1]!.c >= before.lo) out.breakdown.push(i);
    if (K[i - 1]! <= D[i - 1]! && K[i]! > D[i]! && K[i]! < 25) out.kdlow.push(i);
    const r0 = r[i - 1]!;
    const r1 = r[i]!;
    if (r0 !== null && r1 !== null && r0 >= 30 && r1 < 30) out.rsilow.push(i);
    let vs = 0;
    for (let k = i - 20; k < i; k++) vs += b[k]!.v;
    if (b[i]!.v > (vs / 20) * 2 && b[i]!.c > b[i]!.o && b[i]!.c / b[i - 1]!.c - 1 > 0.03) out.volburst.push(i);
  }
  return out;
}

/** 單根 K 線的形狀分類（認圖題用）；不屬於明顯的四種就回傳 null */
export type CandleKind = '長紅 K' | '長黑 K' | '長下影線' | '十字線';
export function candleKind(x: Bar, prevClose: number): CandleKind | null {
  const range = x.h - x.l;
  if (range <= 0 || range / prevClose < 0.025) return null; // 振幅太小的看不清楚
  const body = Math.abs(x.c - x.o);
  const lowerShadow = Math.min(x.o, x.c) - x.l;
  const upperShadow = x.h - Math.max(x.o, x.c);
  if (body / range < 0.1 && lowerShadow / range > 0.25 && upperShadow / range > 0.25) return '十字線';
  if (lowerShadow / range > 0.6 && upperShadow / range < 0.1 && body / range < 0.35) return '長下影線';
  if (body / range > 0.8 && body / prevClose > 0.04) return x.c > x.o ? '長紅 K' : '長黑 K';
  return null;
}
