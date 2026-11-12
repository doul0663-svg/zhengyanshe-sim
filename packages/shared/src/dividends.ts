/**
 * 股利與除權息(官方資料):
 * - 上市公司股利分派情形(證交所 opendata t187ap45_L):董事會、股東會決議的現金股利與配股。
 * - 除權除息預告表:證交所 TWT48U_ALL、櫃買 tpex_exright_prepost。
 * 民國日期(1151110)轉成 2026-11-10;空白或格式不對回傳 null。
 */

type Raw = Record<string, unknown>;

const num = (v: unknown): number | null => {
  const s = String(v ?? '').replace(/,/g, '').trim();
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};
const sum = (...vs: unknown[]): number | null => {
  const ns = vs.map(num).filter((n): n is number => n !== null);
  return ns.length === 0 ? null : Math.round(ns.reduce((a, b) => a + b, 0) * 1e8) / 1e8;
};

export function rocDateToIso(v: unknown): string | null {
  const s = String(v ?? '').trim();
  if (!/^\d{6,7}$/.test(s)) return null;
  const y = Number(s.slice(0, s.length - 4)) + 1911;
  const m = s.slice(-4, -2);
  const d = s.slice(-2);
  if (Number(m) < 1 || Number(m) > 12 || Number(d) < 1 || Number(d) > 31) return null;
  return `${y}-${m}-${d}`;
}

export interface DividendRow {
  code: string;
  /** 股利年度(民國年),例如 115 */
  dividendYear: string;
  /** 所屬年(季)度,例如「第3季」「年度」 */
  period: string;
  /** 期別 */
  term: string;
  /** 決議(擬議)進度,例如「董事會決議」「股東會確認」 */
  status: string | null;
  boardDate: string | null;
  agmDate: string | null;
  /** 每股現金股利合計(盈餘＋法定盈餘公積＋資本公積,元/股) */
  cash: number | null;
  /** 每股配股合計(盈餘轉增資＋公積轉增資,元/股;面額 10 元時,每千股配股數 = 元 × 100) */
  stock: number | null;
}

/** 證交所「上市公司股利分派情形」 */
export function parseTwseDividends(rows: unknown): DividendRow[] {
  if (!Array.isArray(rows)) return [];
  const out = new Map<string, DividendRow>();
  for (const r of rows as Raw[]) {
    const code = String(r['公司代號'] ?? '').trim();
    const dividendYear = String(r['股利年度'] ?? '').trim();
    if (!/^\d{4,6}[A-Z]?$/.test(code) || !dividendYear) continue;
    const period = String(r['股利所屬年(季)度'] ?? '').trim() || '年度';
    const term = String(r['期別'] ?? '').trim();
    const row: DividendRow = {
      code,
      dividendYear,
      period,
      term,
      status: String(r['決議（擬議）進度'] ?? '').trim() || null,
      boardDate: rocDateToIso(r['董事會（擬議）股利分派日']),
      agmDate: rocDateToIso(r['股東會日期']),
      cash: sum(r['股東配發-盈餘分配之現金股利(元/股)'], r['股東配發-法定盈餘公積發放之現金(元/股)'], r['股東配發-資本公積發放之現金(元/股)']),
      stock: sum(r['股東配發-盈餘轉增資配股(元/股)'], r['股東配發-法定盈餘公積轉增資配股(元/股)'], r['股東配發-資本公積轉增資配股(元/股)']),
    };
    out.set(`${code}|${dividendYear}|${period}|${term}`, row);
  }
  return [...out.values()];
}

export interface ExNotice {
  code: string;
  exDate: string;
  /** 除息、除權或除權息 */
  kind: string;
  cash: number | null;
  /** 配股比率(每股配幾元,面額 10 元時每千股配股數 = 值 × 100);沒有就 null */
  stockRatio: number | null;
}

const kindOf = (v: unknown): string => {
  const s = String(v ?? '').trim();
  if (s === '息' || s === '除息') return '除息';
  if (s === '權' || s === '除權') return '除權';
  if (s === '權息' || s === '除權息') return '除權息';
  return s || '除權息';
};

/** 證交所 TWT48U_ALL(除權除息預告表) */
export function parseTwseExNotice(rows: unknown): ExNotice[] {
  if (!Array.isArray(rows)) return [];
  const out: ExNotice[] = [];
  for (const r of rows as Raw[]) {
    const code = String(r['Code'] ?? '').trim();
    const exDate = rocDateToIso(r['Date']);
    if (!code || !exDate) continue;
    out.push({ code, exDate, kind: kindOf(r['Exdividend']), cash: num(r['CashDividend']), stockRatio: num(r['StockDividendRatio']) });
  }
  return out;
}

/** 櫃買 tpex_exright_prepost(除權除息預告) */
export function parseTpexExNotice(rows: unknown): ExNotice[] {
  if (!Array.isArray(rows)) return [];
  const out: ExNotice[] = [];
  for (const r of rows as Raw[]) {
    const code = String(r['SecuritiesCompanyCode'] ?? '').trim();
    const exDate = rocDateToIso(r['ExRrightsExDividendDate']);
    if (!code || !exDate) continue;
    out.push({ code, exDate, kind: kindOf(r['ExRrightsExDividend']), cash: num(r['CashDividend']), stockRatio: num(r['StockDividendRatio']) });
  }
  return out;
}
