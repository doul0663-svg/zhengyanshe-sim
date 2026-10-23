import type { Bar } from './indicators';

/**
 * 「個股相對大盤」的資料摘要:全部由程式計算(報酬、超額報酬、Beta、相關、大盤下跌日的抗跌程度、最大回檔),
 * 再補上籌碼集中度、當沖借券、股本與估值的對照,交給 AI 解讀。AI 只能引用這裡出現的數字。
 */
export interface RelInput {
  code: string;
  name: string;
  /** 個股日 K,由舊到新 */
  bars: Bar[];
  /** 加權指數日 K,由舊到新(只用 close) */
  idxBars: { date: string; close: number }[];
  /** 實收資本額(億元),無資料為 null */
  capitalYi: number | null;
  /** 市值(億元),無資料為 null */
  marketCapYi: number | null;
  /** 集保大戶比例,由舊到新 */
  holders: { date: string; big1000: number; big400: number; holders: number }[];
  /** 當沖比率(%),由舊到新 */
  dayTrade: { date: string; pct: number }[];
  /** 借券賣出餘額(張),由舊到新 */
  sbl: { date: string; balanceLots: number }[];
  /** 大盤背景 */
  market: { foreignTodayYi: number | null; foreign20Yi: number | null; marginAmountYi: number | null; marginPos: number | null } | null;
}

const f = (n: number | null | undefined, d = 2) => (n === null || n === undefined || !Number.isFinite(n) ? '無資料' : n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }));
const sg = (n: number | null | undefined, d = 2) => (n === null || n === undefined || !Number.isFinite(n) ? '無資料' : `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(d)}`);
const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

/** 兩邊都有收盤的日期,各自的日報酬(%) */
export function alignedReturns(bars: Bar[], idx: { date: string; close: number }[]) {
  const ib = new Map(idx.map((r) => [r.date, r.close]));
  const common = bars.filter((b) => ib.has(b.date));
  const out: { date: string; s: number; m: number }[] = [];
  for (let i = 1; i < common.length; i++) {
    const a = common[i - 1]!, b = common[i]!;
    const ma = ib.get(a.date)!, mb = ib.get(b.date)!;
    if (a.close > 0 && ma > 0) out.push({ date: b.date, s: (b.close / a.close - 1) * 100, m: (mb / ma - 1) * 100 });
  }
  return out;
}

/** 近 n 個交易日的報酬 %(以收盤計) */
export const windowReturn = (closes: number[], n: number): number | null => (closes.length > n ? (closes[closes.length - 1]! / closes[closes.length - 1 - n]! - 1) * 100 : null);

/** 區間內最大回檔 %(由區間內的最高點到之後的最低點) */
export function maxDrawdown(closes: number[]): number | null {
  if (closes.length < 5) return null;
  let peak = closes[0]!;
  let dd = 0;
  for (const c of closes) {
    if (c > peak) peak = c;
    dd = Math.min(dd, (c / peak - 1) * 100);
  }
  return dd;
}

export function beta(r: { s: number; m: number }[]): { beta: number | null; corr: number | null } {
  if (r.length < 20) return { beta: null, corr: null };
  const ms = mean(r.map((x) => x.s))!, mm = mean(r.map((x) => x.m))!;
  let cov = 0, vm = 0, vs = 0;
  for (const x of r) {
    cov += (x.s - ms) * (x.m - mm);
    vm += (x.m - mm) ** 2;
    vs += (x.s - ms) ** 2;
  }
  return { beta: vm > 0 ? cov / vm : null, corr: vm > 0 && vs > 0 ? cov / Math.sqrt(vm * vs) : null };
}

export function buildRelativeSection(x: RelInput): string {
  const lines: string[] = [`【相對大盤(程式計算)】${x.name}(${x.code})對照加權指數`];
  const r = alignedReturns(x.bars, x.idxBars);
  const last = r.at(-1);
  if (!last) return `${lines[0]}\n沒有足夠的共同交易日資料。`;
  lines.push(`今日(${last.date}):個股 ${sg(last.s)}%、加權指數 ${sg(last.m)}%,個股減大盤 ${sg(last.s - last.m)} 個百分點`);

  const sc = x.bars.map((b) => b.close);
  const ic = x.idxBars.map((b) => b.close);
  const win = [5, 20, 60].map((n) => {
    const a = windowReturn(sc, n), b = windowReturn(ic, n);
    return `近 ${n} 日:個股 ${sg(a)}% vs 加權 ${sg(b)}%(個股減大盤 ${a !== null && b !== null ? sg(a - b) : '無資料'} 個百分點)`;
  });
  lines.push(win.join(';'));

  const r60 = r.slice(-60);
  const b = beta(r60);
  lines.push(`近 ${r60.length} 個交易日日報酬對大盤:Beta ${f(b.beta)}(大於 1 代表波動比大盤大)、相關係數 ${f(b.corr)}`);

  const down = r60.filter((d) => d.m <= -0.3);
  if (down.length >= 3) {
    const sa = mean(down.map((d) => d.s))!, ma = mean(down.map((d) => d.m))!;
    lines.push(`大盤下跌日(跌幅 0.3% 以上,共 ${down.length} 天):個股平均 ${sg(sa)}%、大盤平均 ${sg(ma)}%,抗跌比 ${f(sa / ma)}(小於 1 代表跌得比大盤少、大於 1 代表跌得比大盤多);個股跌幅小於大盤的有 ${down.filter((d) => d.s > d.m).length} 天`);
  } else lines.push(`近 60 日大盤跌幅 0.3% 以上的日子只有 ${down.length} 天,不足以評估抗跌程度`);
  const up = r60.filter((d) => d.m >= 0.3);
  if (up.length >= 3) {
    const sa = mean(up.map((d) => d.s))!, ma = mean(up.map((d) => d.m))!;
    lines.push(`大盤上漲日(漲幅 0.3% 以上,共 ${up.length} 天):個股平均 ${sg(sa)}%、大盤平均 ${sg(ma)}%,跟漲比 ${f(sa / ma)}`);
  }
  const dd = maxDrawdown(sc.slice(-61));
  const ddm = maxDrawdown(ic.slice(-61));
  lines.push(`近 60 日最大回檔:個股 ${sg(dd, 1)}%、加權 ${sg(ddm, 1)}%`);

  const body: string[] = [];
  if (x.capitalYi !== null) body.push(`實收資本額 ${f(x.capitalYi, 0)} 億元`);
  if (x.marketCapYi !== null) body.push(`市值約 ${f(x.marketCapYi, 0)} 億元`);
  lines.push(`【股本結構】${body.length ? body.join('、') : '無資料'}`);

  const ch: string[] = [];
  const h = x.holders.at(-1), hp = x.holders.at(-2);
  if (h) ch.push(`集保千張大戶持股 ${f(h.big1000)}%、400 張以上 ${f(h.big400)}%、持有人數 ${f(h.holders, 0)}(資料日 ${h.date}${hp ? `;較前一週:千張大戶 ${sg(h.big1000 - hp.big1000)} 個百分點、人數 ${sg(h.holders - hp.holders, 0)}` : ';只有一週資料,無法比較'})`);
  const d = x.dayTrade.at(-1);
  if (d) ch.push(`當沖比率最新 ${f(d.pct, 1)}%(近 20 日平均 ${f(mean(x.dayTrade.slice(-20).map((v) => v.pct)), 1)}%)`);
  const s = x.sbl.at(-1), sp = x.sbl.at(-2);
  if (s) ch.push(`借券賣出餘額 ${f(s.balanceLots, 0)} 張${sp ? `(較前日 ${sg(s.balanceLots - sp.balanceLots, 0)} 張)` : ''}`);
  if (ch.length) lines.push(`【籌碼集中度與短線】${ch.join(';')}`);

  if (x.market) {
    const m: string[] = [];
    if (x.market.foreignTodayYi !== null) m.push(`外資全市場買賣超 今日 ${sg(x.market.foreignTodayYi, 1)} 億元、近 20 日累計 ${sg(x.market.foreign20Yi, 1)} 億元`);
    if (x.market.marginAmountYi !== null) m.push(`上市融資金額餘額 ${f(x.market.marginAmountYi, 0)} 億元${x.market.marginPos !== null ? `(近一年第 ${x.market.marginPos} 百分位)` : ''}`);
    if (m.length) lines.push(`【大盤背景】${m.join(';')}`);
  }
  return lines.join('\n');
}
