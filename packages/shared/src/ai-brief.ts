import type { Bar } from './indicators';
import { aggregateIndustries, changePct, industryNet, type HeatStock } from './heatmap';
import { detectPatterns } from './patterns';
import type { ChipSummary } from './chips';
import { US_INDICES } from './us-index';

/**
 * 把「已經由程式算好的資料」整理成給 AI 讀的精簡文字摘要。
 * 目的:AI 只負責推理,不需要也不能自己查資料;摘要越精簡越省 token,而且每個數字都有出處可以被引用。
 * 這裡全是純函式(沒有網路、沒有 AI),可以單元測試。
 */

type Close = { date: string; close: number };

const f = (v: number | null | undefined, d = 2) => (v === null || v === undefined || Number.isNaN(v) ? '無資料' : v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }));
const pct = (a: number | null | undefined, b: number | null | undefined) => (a == null || b == null || b === 0 ? '無資料' : `${a >= b ? '+' : ''}${(((a - b) / b) * 100).toFixed(2)}%`);
const sgn = (v: number | null | undefined, d = 0) => (v == null ? '無資料' : `${v >= 0 ? '+' : ''}${f(v, d)}`);
const yi = (v: number | null) => (v === null ? '未公布' : `${v >= 0 ? '+' : '−'}${(Math.abs(v) / 1e8).toFixed(1)} 億`);

/** 價格序列(由舊到新)的重點:最新、1/5/20 日漲跌、與 20/60 日均線的關係、近 60 日高低位置 */
function seriesFacts(rows: Close[]): string {
  if (rows.length === 0) return '無資料';
  const last = rows[rows.length - 1]!;
  const at = (n: number) => rows[rows.length - 1 - n]?.close ?? null;
  const avg = (n: number) => (rows.length >= n ? rows.slice(-n).reduce((a, r) => a + r.close, 0) / n : null);
  const win = rows.slice(-60);
  const hi = Math.max(...win.map((r) => r.close));
  const lo = Math.min(...win.map((r) => r.close));
  const pos = hi > lo ? Math.round(((last.close - lo) / (hi - lo)) * 100) : null;
  return `${last.date} 收 ${f(last.close)};較前日 ${pct(last.close, at(1))}、5 日 ${pct(last.close, at(5))}、20 日 ${pct(last.close, at(20))};20 日均線 ${f(avg(20))}、60 日均線 ${f(avg(60))};近 60 日區間 ${f(lo)}–${f(hi)},目前位於區間 ${pos ?? '無資料'}%`;
}

export interface MarketBriefInput {
  /** 加權指數收盤,由舊到新 */
  index: Close[];
  /** 台指期近月,由新到舊 */
  futures: { trade_date: string; session: 'day' | 'night'; close: number | null }[];
  /** 選擇權 PCR,由新到舊 */
  pcr: { trade_date: string; pcr_volume: number | null; pcr_oi: number | null }[];
  /** 三大法人台指期未平倉,由新到舊 */
  inst: { trade_date: string; investor: 'foreign' | 'trust' | 'dealer'; net_oi: number | null }[];
  /** 美股四大指數收盤,由舊到新 */
  us: Partial<Record<(typeof US_INDICES)[number]['key'], Close[]>>;
  /** 近期已公布的美國經濟數據 */
  events: { title: string; release_at: string; actual: number | null; previous: number | null; unit: string | null }[];
}

export function buildMarketBrief(x: MarketBriefInput): string {
  const lines: string[] = ['【大盤資料摘要】'];
  lines.push(`加權指數:${seriesFacts(x.index)}`);

  const day = x.futures.filter((r) => r.session === 'day' && r.close !== null);
  const night = x.futures.find((r) => r.session === 'night' && r.close !== null);
  if (day[0]) lines.push(`台指期近月日盤:${day[0].trade_date} 收 ${f(day[0].close, 0)},較前一日日盤 ${pct(day[0].close, day[1]?.close)}${night ? `;最新夜盤收 ${f(night.close, 0)}(${night.trade_date})` : ''}`);

  const p = x.pcr[0];
  if (p) {
    const avg5 = x.pcr.length >= 5 ? x.pcr.slice(0, 5).reduce((a, r) => a + (r.pcr_volume ?? 0), 0) / 5 : null;
    lines.push(`選擇權 Put/Call Ratio(${p.trade_date}):成交量比 ${f(p.pcr_volume)}、未平倉比 ${f(p.pcr_oi)};近 5 日成交量比平均 ${f(avg5)}(1.0 以上代表 Put 較多,僅描述市場部位)`);
  }

  const latestInst = x.inst[0]?.trade_date;
  if (latestInst) {
    const names = { foreign: '外資', trust: '投信', dealer: '自營商' } as const;
    const prevDate = x.inst.find((r) => r.trade_date < latestInst)?.trade_date;
    const parts = (['foreign', 'trust', 'dealer'] as const).map((k) => {
      const now = x.inst.find((r) => r.trade_date === latestInst && r.investor === k);
      const prev = prevDate ? x.inst.find((r) => r.trade_date === prevDate && r.investor === k) : undefined;
      return `${names[k]}淨 ${sgn(now?.net_oi)} 口(較前一日 ${sgn(now?.net_oi != null && prev?.net_oi != null ? now.net_oi - prev.net_oi : null)})`;
    });
    lines.push(`三大法人台指期未平倉淨部位(${latestInst}):${parts.join('、')}`);
  }

  const usLines = US_INDICES.map((i) => {
    const rows = x.us[i.key] ?? [];
    const last = rows.at(-1);
    return `${i.name}:${last ? `${last.date} 收 ${f(last.close)};較前日 ${pct(last.close, rows.at(-2)?.close)}、5 日 ${pct(last.close, rows.at(-6)?.close)}` : '無資料'}`;
  });
  lines.push('美股指數:', ...usLines.map((l) => `  - ${l}`));

  const ev = x.events.filter((e) => e.actual !== null).sort((a, b) => b.release_at.localeCompare(a.release_at)).slice(0, 6);
  if (ev.length) lines.push('近期已公布的美國經濟數據:', ...ev.map((e) => `  - ${e.title}(${e.release_at.slice(0, 10)}):公布 ${f(e.actual)}${e.unit ?? ''}、前值 ${f(e.previous)}${e.unit ?? ''}`));
  return lines.join('\n');
}

/** 某產業在全市場熱力圖中的位置,以及產業內成交金額最大的幾檔(熱力圖只含上市股) */
export function buildIndustryBrief(stocks: HeatStock[], industryCode: string, date: string): string {
  const aggs = aggregateIndustries(stocks);
  const mine = aggs.find((a) => a.industry === industryCode);
  if (!mine) return '【產業資料摘要】沒有這個產業的熱力圖資料。';
  const totalValue = aggs.reduce((a, g) => a + g.value, 0);
  const byChange = [...aggs].sort((a, b) => b.changePct - a.changePct);
  const rank = byChange.findIndex((a) => a.industry === industryCode) + 1;
  const modes = [['foreign', '外資'], ['trust', '投信'], ['dealer', '自營商']] as const;
  const flow = modes.map(([m, n]) => `${n} ${yi(industryNet(mine, m))}`).join('、');
  const top = mine.stocks.slice(0, 5).map((s) => `${s.name}(${s.code}) ${changePct(s) >= 0 ? '+' : ''}${changePct(s).toFixed(2)}%、成交 ${(s.value / 1e8).toFixed(1)} 億`);
  const best = byChange.slice(0, 3).map((a) => `${a.name} ${a.changePct >= 0 ? '+' : ''}${a.changePct.toFixed(2)}%`);
  const worst = byChange.slice(-3).reverse().map((a) => `${a.name} ${a.changePct.toFixed(2)}%`);
  return [
    `【產業資料摘要】資料日 ${date};產業:${mine.name}(${mine.stocks.length} 檔上市股,不含上櫃)`,
    `產業加權漲跌 ${mine.changePct >= 0 ? '+' : ''}${mine.changePct.toFixed(2)}%(全市場 ${aggs.length} 個產業中第 ${rank} 強);成交金額 ${(mine.value / 1e8).toFixed(0)} 億,占全市場 ${((mine.value / totalValue) * 100).toFixed(1)}%`,
    `三大法人買賣超金額估計(買賣超張數 × 收盤價):${flow}`,
    `產業內成交金額前 5 名:${top.join(';')}`,
    `全市場漲幅前 3 名產業:${best.join('、')};跌幅前 3 名:${worst.join('、')}`,
  ].join('\n');
}

export interface PeerRow {
  code: string;
  name: string;
  /** 日 K,由舊到新 */
  bars: Bar[];
}

/** 連續上漲天數(收盤高於前一日),由最新往回數 */
export function upStreak(bars: Bar[]): number {
  let n = 0;
  for (let i = bars.length - 1; i >= 1; i--) {
    if (bars[i]!.close > bars[i - 1]!.close) n++;
    else break;
  }
  return n;
}

/** 兩檔近 n 日報酬的相關係數(用日報酬),資料不足回傳 null */
export function returnCorrelation(a: Bar[], b: Bar[], n = 60): number | null {
  const bm = new Map(b.map((x) => [x.date, x.close]));
  const common = a.filter((x) => bm.has(x.date)).slice(-(n + 1));
  if (common.length < 20) return null;
  const ra: number[] = [];
  const rb: number[] = [];
  for (let i = 1; i < common.length; i++) {
    const a0 = common[i - 1]!.close;
    const b0 = bm.get(common[i - 1]!.date)!;
    if (a0 <= 0 || b0 <= 0) continue;
    ra.push(common[i]!.close / a0 - 1);
    rb.push(bm.get(common[i]!.date)! / b0 - 1);
  }
  const m = ra.length;
  if (m < 15) return null;
  const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
  const ma = mean(ra);
  const mb = mean(rb);
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < m; i++) {
    sab += (ra[i]! - ma) * (rb[i]! - mb);
    saa += (ra[i]! - ma) ** 2;
    sbb += (rb[i]! - mb) ** 2;
  }
  return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : null;
}

/**
 * 同業與連動股對照表:本檔 vs 同產業/高相關的股票,各自的今日漲跌、5 日漲跌、連漲天數、量比(今日量 ÷ 20 日均量)。
 * 用來回答「為什麼這檔先漲、同業卻沒動」這類問題;表格由程式算,AI 只負責解讀。
 */
export function buildPeerTable(self: PeerRow, peers: (PeerRow & { sameIndustry: boolean })[]): string {
  const facts = (r: PeerRow) => {
    const b = r.bars;
    const last = b.at(-1);
    if (!last) return null;
    const avgVol = b.length >= 21 ? b.slice(-21, -1).reduce((s, x) => s + x.volume, 0) / 20 : null;
    return {
      d1: pct(last.close, b.at(-2)?.close),
      d5: pct(last.close, b.at(-6)?.close),
      streak: upStreak(b),
      volx: avgVol ? (last.volume / avgVol).toFixed(1) : '無資料',
      date: last.date,
    };
  };
  const line = (r: PeerRow, extra: string) => {
    const x = facts(r);
    return x ? `  - ${r.name}(${r.code})${extra}:今日 ${x.d1}、5 日 ${x.d5}、連漲 ${x.streak} 日、量比 ${x.volx} 倍` : `  - ${r.name}(${r.code}):無資料`;
  };
  const rows = peers
    .map((p) => ({ p, corr: returnCorrelation(self.bars, p.bars) }))
    .sort((a, b) => (b.corr ?? -2) - (a.corr ?? -2) || Number(b.p.sameIndustry) - Number(a.p.sameIndustry))
    .slice(0, 8);
  return [
    '【同業與連動股對照】(量比 = 今日成交量 ÷ 前 20 日均量;相關係數 = 近 60 日日報酬的相關性,越接近 1 代表平常走勢越像)',
    line(self, '〔本檔〕'),
    ...rows.map(({ p, corr }) => line(p, `〔${p.sameIndustry ? '同產業' : '走勢相近'}${corr === null ? '' : `,相關 ${corr.toFixed(2)}`}〕`)),
  ].join('\n');
}

export interface StockBriefInput {
  code: string;
  name: string;
  industry: string | null;
  /** 日 K,由舊到新 */
  bars: Bar[];
  /** 最新一列技術指標 */
  ind: { ma5: number | null; ma10: number | null; ma20: number | null; ma60: number | null; dif: number | null; dea: number | null; macd_hist: number | null; k: number | null; d: number | null; rsi14: number | null; bb_upper: number | null; bb_lower: number | null } | null;
  /** 所有已觸發的訊號(技術面、籌碼面、基本面、價格形態) */
  signals: { category: string; name: string; direction: string; strength?: number }[];
  chip: ChipSummary | null;
  fund: {
    pe: number | null;
    pb: number | null;
    dividendYield: number | null;
    peRank: number | null;
    epsTtm: number | null;
    targetLow: number | null;
    targetMid: number | null;
    targetHigh: number | null;
    revenue: { yearMonth: string; yoy: number | null }[];
    eps: { yearQuarter: string; eps: number | null }[];
  } | null;
}

export function buildStockBrief(x: StockBriefInput): string {
  const last = x.bars.at(-1);
  const lines: string[] = [`【個股資料摘要】${x.name}(${x.code})${x.industry ? `,產業:${x.industry}` : ''}`];
  lines.push(`價格:${seriesFacts(x.bars.map((b) => ({ date: b.date, close: b.close })))}`);
  if (last) {
    const avgVol = x.bars.length >= 21 ? x.bars.slice(-21, -1).reduce((a, b) => a + b.volume, 0) / 20 : null;
    lines.push(`最新一日:開 ${f(last.open)} 高 ${f(last.high)} 低 ${f(last.low)} 收 ${f(last.close)};成交量 ${f(last.volume, 0)} 張,為前 20 日均量的 ${avgVol ? (last.volume / avgVol).toFixed(2) : '無資料'} 倍;連續上漲 ${upStreak(x.bars)} 日`);
  }
  if (x.ind) {
    const i = x.ind;
    lines.push(`技術指標:MA5 ${f(i.ma5)} / MA10 ${f(i.ma10)} / MA20 ${f(i.ma20)} / MA60 ${f(i.ma60)};MACD DIF ${f(i.dif)} DEA ${f(i.dea)} 柱 ${f(i.macd_hist)};KD K ${f(i.k, 1)} D ${f(i.d, 1)};RSI14 ${f(i.rsi14, 1)};布林上軌 ${f(i.bb_upper)} 下軌 ${f(i.bb_lower)}`);
  }
  const hits = detectPatterns(x.bars, 10).slice(0, 5).map((h) => `${h.date} ${h.signals.map((s) => `${s.name}(${s.direction})`).join('、')}`);
  lines.push(`近 10 個交易日的 K 線型態:${hits.length ? hits.join(';') : '無'}`);
  if (x.signals.length) lines.push(`已觸發訊號:${x.signals.map((s) => `[${s.category}]${s.name}(${s.direction})`).join('、')}`);
  if (x.chip) {
    const c = x.chip;
    const e = (n: string, v: ChipSummary['foreign']) => `${n} 今日 ${sgn(v.today)}、5 日 ${sgn(v.sum5)}、20 日 ${sgn(v.sum20)}、連${v.streak >= 0 ? '買' : '賣'} ${Math.abs(v.streak)} 日`;
    lines.push(`籌碼(${c.date},單位張):${e('外資', c.foreign)};${e('投信', c.trust)};${e('自營商', c.dealer)}。融資餘額 ${f(c.margin.balance, 0)}(今日 ${sgn(c.margin.change1)}、5 日 ${c.margin.change5Pct == null ? '無資料' : `${c.margin.change5Pct.toFixed(1)}%`}),融券餘額 ${f(c.short.balance, 0)},券資比 ${c.shortRatio == null ? '無資料' : `${c.shortRatio.toFixed(1)}%`}`);
  }
  if (x.fund) {
    const u = x.fund;
    lines.push(`估值:本益比 ${f(u.pe)}、股價淨值比 ${f(u.pb)}、殖利率 ${f(u.dividendYield)}%;本益比位於自身歷史 ${u.peRank == null ? '無資料' : `${Math.round(u.peRank * 100)}%`} 位置(越高代表比過去越貴)`);
    if (u.targetMid != null) lines.push(`本益比河流圖模型區間(近四季 EPS ${f(u.epsTtm)} × 歷史本益比百分位):保守 ${f(u.targetLow)} / 中性 ${f(u.targetMid)} / 樂觀 ${f(u.targetHigh)};這只是歷史估值的機械計算,不是預測`);
    if (u.revenue.length) lines.push(`月營收年增率:${u.revenue.slice(0, 4).map((r) => `${r.yearMonth} ${r.yoy == null ? '無資料' : `${r.yoy.toFixed(1)}%`}`).join('、')}`);
    if (u.eps.length) lines.push(`單季 EPS:${u.eps.map((r) => `${r.yearQuarter} ${f(r.eps)}`).join('、')}`);
  }
  return lines.join('\n');
}
