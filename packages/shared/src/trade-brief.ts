import type { Bar } from './indicators';
import { regressionChannel, supportResistance, zigzag } from './trendlines';

/**
 * 「買賣點分析」要交給 AI 的價位資料:全部由程式依固定的技術分析規則算好(均線、布林通道、KD、MACD、RSI、ATR、
 * 支撐壓力、趨勢通道、斐波那契回檔),再把「各指標指出的價位」彙整成候選價位與匯聚區。AI 只能引用這裡的數字,不能自己編價位。
 * 純函式,沒有網路與 AI,可以單元測試。
 */

export interface TradeIndRow {
  date: string;
  ma5: number | null;
  ma10: number | null;
  ma20: number | null;
  ma60: number | null;
  dif: number | null;
  dea: number | null;
  macd_hist: number | null;
  k: number | null;
  d: number | null;
  rsi14: number | null;
  bb_upper: number | null;
  bb_mid: number | null;
  bb_lower: number | null;
}

export interface TradeBriefInput {
  code: string;
  name: string;
  /** 日 K,由舊到新(至少 30 根) */
  bars: Bar[];
  /** 技術指標列,由舊到新 */
  ind: TradeIndRow[];
  /** 籌碼、估值等額外資料行(原樣附上) */
  extraLines?: string[];
}

const f = (v: number | null | undefined, d = 2) => (v === null || v === undefined || Number.isNaN(v) ? '無資料' : v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }));
const pct = (a: number, b: number) => `${a >= b ? '+' : '−'}${(Math.abs(a / b - 1) * 100).toFixed(2)}%`;

/** 平均真實波幅 ATR(簡單平均,預設 14 日):一天正常的價格波動幅度,用來估停損距離 */
export function atr(bars: Bar[], n = 14): number | null {
  if (bars.length < n + 1) return null;
  const trs: number[] = [];
  for (let i = bars.length - n; i < bars.length; i++) {
    const b = bars[i]!;
    const pc = bars[i - 1]!.close;
    trs.push(Math.max(b.high - b.low, Math.abs(b.high - pc), Math.abs(b.low - pc)));
  }
  return trs.reduce((a, x) => a + x, 0) / n;
}

export interface Candidate {
  price: number;
  source: string;
}
export interface Zone {
  low: number;
  high: number;
  center: number;
  sources: string[];
}

/** 把價位相近(預設 1.2% 內)的候選合併成「匯聚區」,來源越多代表越多個指標指向同一區 */
export function clusterZones(cands: Candidate[], tol = 0.012): Zone[] {
  const sorted = [...cands].sort((a, b) => a.price - b.price);
  const zones: Candidate[][] = [];
  for (const c of sorted) {
    const last = zones[zones.length - 1];
    if (last && c.price <= last[0]!.price * (1 + tol)) last.push(c);
    else zones.push([c]);
  }
  return zones.map((z) => ({ low: z[0]!.price, high: z[z.length - 1]!.price, center: z.reduce((a, c) => a + c.price, 0) / z.length, sources: [...new Set(z.map((c) => c.source))] }));
}

export function buildTradeBrief(x: TradeBriefInput): string {
  const { bars, ind } = x;
  const last = bars[bars.length - 1];
  const cur = ind[ind.length - 1];
  if (!last || !cur || bars.length < 30) return `【買賣點資料】${x.name}(${x.code})歷史資料不足(少於 30 個交易日),無法計算。`;
  const prev = ind[ind.length - 2];
  const price = last.close;
  const lines: string[] = [`【買賣點分析用的價位資料】${x.name}(${x.code}),資料日 ${last.date},最新收盤 ${f(price)}`];

  const vol20 = bars.length >= 21 ? bars.slice(-21, -1).reduce((a, b) => a + b.volume, 0) / 20 : null;
  lines.push(`最新一日:開 ${f(last.open)} 高 ${f(last.high)} 低 ${f(last.low)} 收 ${f(last.close)};成交量為前 20 日均量的 ${vol20 ? (last.volume / vol20).toFixed(2) : '無資料'} 倍`);

  // 均線
  const maTxt = (['ma5', 'ma10', 'ma20', 'ma60'] as const).map((k) => `${k.toUpperCase()} ${f(cur[k])}`).join(' / ');
  const align = cur.ma5 !== null && cur.ma10 !== null && cur.ma20 !== null && cur.ma60 !== null ? (cur.ma5 > cur.ma10 && cur.ma10 > cur.ma20 && cur.ma20 > cur.ma60 ? '多頭排列' : cur.ma5 < cur.ma10 && cur.ma10 < cur.ma20 && cur.ma20 < cur.ma60 ? '空頭排列' : '糾結(非明確多空排列)') : '無資料';
  lines.push(`均線:${maTxt};收盤相對 MA20 ${cur.ma20 ? pct(price, cur.ma20) : '無資料'}、相對 MA60 ${cur.ma60 ? pct(price, cur.ma60) : '無資料'};${align}`);

  // 布林通道
  if (cur.bb_upper !== null && cur.bb_lower !== null && cur.bb_mid !== null) {
    const pb = ((price - cur.bb_lower) / (cur.bb_upper - cur.bb_lower)) * 100;
    lines.push(`布林通道(20,±2):上軌 ${f(cur.bb_upper)}、中線 ${f(cur.bb_mid)}、下軌 ${f(cur.bb_lower)};帶寬 ${(((cur.bb_upper - cur.bb_lower) / cur.bb_mid) * 100).toFixed(1)}%;收盤位於通道的 ${pb.toFixed(0)}%(0% = 下軌、100% = 上軌)`);
  }

  // KD、MACD、RSI
  const kdCross = cur.k !== null && cur.d !== null && prev?.k != null && prev?.d != null ? (prev.k <= prev.d && cur.k > cur.d ? '今日黃金交叉(K 由下往上穿過 D)' : prev.k >= prev.d && cur.k < cur.d ? '今日死亡交叉(K 由上往下穿過 D)' : cur.k > cur.d ? 'K 在 D 之上' : 'K 在 D 之下') : '無資料';
  lines.push(`KD:K ${f(cur.k, 1)}、D ${f(cur.d, 1)}(前一日 K ${f(prev?.k, 1)}、D ${f(prev?.d, 1)});${kdCross}`);
  const macdCross = cur.dif !== null && cur.dea !== null && prev?.dif != null && prev?.dea != null ? (prev.dif <= prev.dea && cur.dif > cur.dea ? '今日 DIF 上穿 DEA' : prev.dif >= prev.dea && cur.dif < cur.dea ? '今日 DIF 下穿 DEA' : cur.dif > cur.dea ? 'DIF 在 DEA 之上' : 'DIF 在 DEA 之下') : '無資料';
  lines.push(`MACD(12,26,9):DIF ${f(cur.dif)}、DEA ${f(cur.dea)}、柱狀 ${f(cur.macd_hist)}(前一日 ${f(prev?.macd_hist)});${macdCross};DIF ${cur.dif !== null && cur.dif >= 0 ? '在零軸上' : '在零軸下'}`);
  lines.push(`RSI(14):${f(cur.rsi14, 1)}(70 以上偏熱、30 以下偏冷)`);

  // ATR 與區間
  const a = atr(bars);
  lines.push(`ATR(14,一天的正常波動幅度):${f(a)}(約占股價 ${a ? ((a / price) * 100).toFixed(2) : '—'}%)`);
  const hl = (n: number) => {
    const w = bars.slice(-n);
    return { hi: Math.max(...w.map((b) => b.high)), lo: Math.min(...w.map((b) => b.low)) };
  };
  const h20 = hl(20);
  const h60 = hl(60);
  lines.push(`近 20 日高 ${f(h20.hi)}、低 ${f(h20.lo)};近 60 日高 ${f(h60.hi)}、低 ${f(h60.lo)}`);

  // 轉折、支撐壓力、通道、斐波那契
  const pivots = zigzag(bars, 0.05);
  const recent = pivots.slice(-6);
  lines.push(`近期轉折點(敏感度 5%):${recent.map((p) => `${p.date.slice(5)} ${p.type === 'high' ? '高' : '低'} ${f(p.price)}${p.confirmed ? '' : '(未確認)'}`).join('、') || '無'}`);
  const levels = supportResistance(pivots, price);
  lines.push(`支撐壓力(轉折價位歸納):${levels.map((l) => `${l.kind} ${f(l.price)}(碰 ${l.touches} 次,距現價 ${l.distancePct >= 0 ? '+' : ''}${l.distancePct.toFixed(1)}%)`).join('、') || '無'}`);
  const ch = regressionChannel(bars, 60);
  if (ch) {
    const i = ch.mid.length - 1;
    lines.push(`趨勢通道(近 60 日迴歸 ±2 標準差):下軌 ${f(ch.lower[i])}、中線 ${f(ch.mid[i])}、上軌 ${f(ch.upper[i])};每日斜率 ${ch.slopePctPerDay >= 0 ? '+' : ''}${ch.slopePctPerDay.toFixed(3)}%、R² ${ch.r2.toFixed(2)}(越接近 1 通道越可靠)`);
  }
  const confirmed = pivots.filter((p) => p.confirmed);
  const fibLevels: Candidate[] = [];
  if (confirmed.length >= 2) {
    const b = confirmed[confirmed.length - 1]!;
    const a0 = confirmed[confirmed.length - 2]!;
    const hi = Math.max(a0.price, b.price);
    const lo = Math.min(a0.price, b.price);
    const up = b.type === 'high'; // 最近一段是上漲(低 → 高):看回檔;反之看反彈
    const ratios = [0.382, 0.5, 0.618];
    const vals = ratios.map((r) => ({ r, p: up ? hi - (hi - lo) * r : lo + (hi - lo) * r }));
    lines.push(`斐波那契(最近一段${up ? '上漲' : '下跌'}:${a0.date.slice(5)} ${f(a0.price)} → ${b.date.slice(5)} ${f(b.price)}),${up ? '回檔' : '反彈'}位置:${vals.map((v) => `${v.r} → ${f(v.p)}`).join('、')}`);
    for (const v of vals) fibLevels.push({ price: v.p, source: `斐波那契 ${v.r}` });
  }
  if (x.extraLines?.length) lines.push(...x.extraLines);

  // 候選價位與匯聚區
  const cands: Candidate[] = [];
  const add = (p: number | null | undefined, source: string) => {
    if (p !== null && p !== undefined && p > 0) cands.push({ price: p, source });
  };
  add(cur.ma5, 'MA5');
  add(cur.ma10, 'MA10');
  add(cur.ma20, 'MA20');
  add(cur.ma60, 'MA60');
  add(cur.bb_lower, '布林下軌');
  add(cur.bb_mid, '布林中線');
  add(cur.bb_upper, '布林上軌');
  if (ch) {
    const i = ch.mid.length - 1;
    add(ch.lower[i], '通道下軌');
    add(ch.mid[i], '通道中線');
    add(ch.upper[i], '通道上軌');
  }
  for (const l of levels) add(l.price, `${l.kind}位(碰 ${l.touches} 次)`);
  for (const c of fibLevels) cands.push(c);
  add(h20.lo, '近 20 日低');
  add(h20.hi, '近 20 日高');
  add(h60.lo, '近 60 日低');
  add(h60.hi, '近 60 日高');
  // 收盤相對各指標價位的位置:避免 AI 把「接近」或「還在上方」讀成「跌破」
  const rel = cands
    .filter((c) => /^(MA\d+|布林|通道)/.test(c.source))
    .map((c) => `${c.source} ${f(c.price)}:收盤在其${price >= c.price ? '上方' : '下方'} ${(Math.abs(price / c.price - 1) * 100).toFixed(1)}%`);
  lines.push(`【價位關係】(只有這裡寫「下方」才算跌破,寫「上方」就是還沒跌破)\n  - ${rel.join('\n  - ')}`);
  const zones = clusterZones(cands);
  const below = zones.filter((z) => z.center < price).sort((p, q) => q.center - p.center).slice(0, 4);
  const above = zones.filter((z) => z.center >= price).sort((p, q) => p.center - q.center).slice(0, 4);
  const zt = (z: Zone) => `${f(z.low)}–${f(z.high)}(中心 ${f(z.center)},距現價 ${pct(z.center, price)},匯聚 ${z.sources.length} 項:${z.sources.join('、')})`;
  lines.push('【匯聚區】(價位相近的指標合併;匯聚項目愈多,代表愈多指標指向同一價位)');
  lines.push(`現價下方(可能的支撐/買進觀察區,由近到遠):${below.length ? '\n  - ' + below.map(zt).join('\n  - ') : '無'}`);
  lines.push(`現價上方(可能的壓力/賣出觀察區,由近到遠):${above.length ? '\n  - ' + above.map(zt).join('\n  - ') : '無'}`);
  if (a) lines.push(`停損距離參考:現價 − 1.5 × ATR = ${f(price - 1.5 * a)};現價 − 2 × ATR = ${f(price - 2 * a)}`);
  return lines.join('\n');
}
