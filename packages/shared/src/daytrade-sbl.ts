/**
 * 證交所個股當日沖銷(TWTB4U)與借券賣出(TWT93U)。單位都是「股」;網頁顯示時再換成張。
 */
export interface DayTradeRow {
  code: string;
  shares: number;
  buyAmount: number;
  sellAmount: number;
}
export interface SblRow {
  code: string;
  /** 借券當日賣出(股) */
  sell: number;
  /** 借券賣出當日餘額(股) */
  balance: number;
}

const n = (v: unknown): number => {
  const x = Number(String(v ?? '').replace(/,/g, '').trim());
  return Number.isFinite(x) ? x : 0;
};
const rocToIso = (s: string | undefined) => (s && /^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : null);

interface Table {
  fields?: string[];
  data?: unknown[][];
}

/** TWTB4U:找出含「證券代號」欄的明細表,取當日沖銷成交股數與買賣金額。 */
export function parseDayTrading(json: unknown): { date: string | null; rows: DayTradeRow[] } {
  const j = json as { stat?: string; date?: string; tables?: Table[] } | null;
  if (!j || j.stat !== 'OK') return { date: null, rows: [] };
  const t = (j.tables ?? []).find((x) => x.fields?.includes('證券代號'));
  if (!t?.fields || !t.data) return { date: rocToIso(j.date), rows: [] };
  const ix = (name: string) => t.fields!.findIndex((f) => f.includes(name));
  const iCode = ix('證券代號'), iShares = ix('成交股數'), iBuy = ix('買進成交金額'), iSell = ix('賣出成交金額');
  const rows: DayTradeRow[] = [];
  for (const r of t.data) {
    const code = String(r[iCode] ?? '').trim();
    const shares = n(r[iShares]);
    if (!code || shares <= 0) continue;
    rows.push({ code, shares, buyAmount: n(r[iBuy]), sellAmount: n(r[iSell]) });
  }
  return { date: rocToIso(j.date), rows };
}

/** TWT93U:欄位前半是融券、後半是借券賣出(各有「前日餘額…」),借券賣出取第二組的「當日賣出」與「當日餘額」。 */
export function parseSbl(json: unknown): { date: string | null; rows: SblRow[] } {
  const j = json as { stat?: string; date?: string; fields?: string[]; data?: unknown[][] } | null;
  if (!j || j.stat !== 'OK' || !j.fields || !j.data) return { date: null, rows: [] };
  const iSell = j.fields.indexOf('當日賣出');
  const iBal = j.fields.lastIndexOf('當日餘額');
  if (iSell < 0 || iBal < 0) return { date: rocToIso(j.date), rows: [] };
  const rows: SblRow[] = [];
  for (const r of j.data) {
    const code = String(r[0] ?? '').trim();
    const balance = n(r[iBal]);
    const sell = n(r[iSell]);
    if (!code || (balance <= 0 && sell <= 0)) continue;
    rows.push({ code, sell, balance });
  }
  return { date: rocToIso(j.date), rows };
}

/** MI_MARGN(selectType=MS)信用交易統計:全市場融資餘額(張)、融券餘額(張)、融資金額餘額(仟元)。 */
export interface MarketMargin {
  date: string | null;
  marginLots: number;
  shortLots: number;
  marginAmountK: number;
}
export function parseMarketMargin(json: unknown): MarketMargin | null {
  const j = json as { stat?: string; date?: string; tables?: Table[] } | null;
  if (!j || j.stat !== 'OK') return null;
  const t = (j.tables ?? []).find((x) => x.fields?.[0] === '項目' && x.data?.length);
  if (!t?.fields || !t.data) return null;
  const bal = t.fields.length - 1; // 「今日餘額」是最後一欄
  const find = (name: string) => t.data!.find((r) => String(r[0]).startsWith(name));
  const m = find('融資(交易單位)');
  const s = find('融券(交易單位)');
  const a = find('融資金額');
  if (!m || !s || !a) return null;
  return { date: rocToIso(j.date), marginLots: n(m[bal]), shortLots: n(s[bal]), marginAmountK: n(a[bal]) };
}
