import { parseMargin, parseT86, type ChipRow, type InstitutionalDay, type MarginDay } from '@zys/shared';
import { db } from './db';
import { selectAll } from './db-util';
import { fetchJson } from './http';
import { fetchTpexInstitutional, fetchTpexMargin } from './tpex-data';

const compact = (iso: string) => iso.replaceAll('-', '');

/** 三大法人買賣超(證交所 T86)。休市或尚未公布回傳 null。 */
export async function fetchInstitutional(date: string): Promise<Map<string, InstitutionalDay> | null> {
  return parseT86(await fetchJson(`https://www.twse.com.tw/rwd/zh/fund/T86?date=${compact(date)}&selectType=ALLBUT0999&response=json`));
}

/** 融資融券餘額(證交所 MI_MARGN)。休市或尚未公布回傳 null。 */
export async function fetchMarginDay(date: string): Promise<Map<string, MarginDay> | null> {
  return parseMargin(await fetchJson(`https://www.twse.com.tw/rwd/zh/marginTrading/MI_MARGN?date=${compact(date)}&selectType=ALL&response=json`));
}

/**
 * 上市 + 上櫃合併的三大法人買賣超。上市還沒公布 → null(尚未公布)。
 * 上櫃還沒公布或失敗:一般情況回傳 null 等下一個時段再試(避免上櫃資料整天缺漏);FINAL=1(當天最後一次機會)才只用上市的。
 */
export async function fetchInstitutionalAll(date: string): Promise<Map<string, InstitutionalDay> | null> {
  const tse = await fetchInstitutional(date);
  if (!tse) return null;
  const otc = await fetchTpexInstitutional(date).catch(() => null);
  if (!otc) return process.env.FINAL === '1' ? tse : null;
  return new Map([...tse, ...otc]);
}

/** 上市 + 上櫃合併的融資融券餘額,規則同上。 */
export async function fetchMarginAll(date: string): Promise<Map<string, MarginDay> | null> {
  const tse = await fetchMarginDay(date);
  if (!tse) return null;
  const otc = await fetchTpexMargin(date).catch(() => null);
  if (!otc) return process.env.FINAL === '1' ? tse : null;
  return new Map([...tse, ...otc]);
}

/** 全部啟用中的股票代號(上市 + 上櫃)。 */
export async function wantedActiveCodes(): Promise<Set<string>> {
  const rows = await selectAll<{ code: string }>((a, b) => db.from('stocks').select('code').eq('is_active', true).order('code').range(a, b));
  return new Set(rows.map((s) => s.code));
}

/** 啟用中且為上市的股票代號。 */
export async function wantedTseCodes(): Promise<Set<string>> {
  const rows = await selectAll<{ code: string }>((a, b) => db.from('stocks').select('code').eq('is_active', true).eq('market', 'tse').order('code').range(a, b));
  return new Set(rows.map((s) => s.code));
}

/**
 * 寫入某日的籌碼資料。法人與融資融券公布時間不同,所以可以只帶其中一種:
 * 只會更新有帶的欄位,不會把另一種已存在的欄位清掉。
 */
export async function upsertChips(
  date: string,
  wanted: Set<string>,
  inst: Map<string, InstitutionalDay> | null,
  margin: Map<string, MarginDay> | null,
): Promise<number> {
  const rows: Record<string, unknown>[] = [];
  for (const code of wanted) {
    const i = inst?.get(code);
    const m = margin?.get(code);
    if (!i && !m) continue;
    const row: Record<string, unknown> = { code, date };
    if (i) Object.assign(row, { foreign_net: i.foreign, trust_net: i.trust, dealer_net: i.dealer });
    if (m) Object.assign(row, { margin_balance: m.margin, short_balance: m.short });
    rows.push(row);
  }
  for (let k = 0; k < rows.length; k += 200) {
    const { error } = await db.from('chips_daily').upsert(rows.slice(k, k + 200));
    if (error) throw new Error(`寫入 chips_daily 失敗: ${error.message}`);
  }
  return rows.length;
}

/** 讀出某檔最近 n 筆籌碼資料(由舊到新)。 */
export async function loadChips(code: string, n = 60): Promise<ChipRow[]> {
  const { data, error } = await db
    .from('chips_daily')
    .select('date, foreign_net, trust_net, dealer_net, margin_balance, short_balance')
    .eq('code', code)
    .order('date', { ascending: false })
    .limit(n);
  if (error) throw new Error(`讀取 ${code} 籌碼失敗: ${error.message}`);
  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return (data ?? [])
    .map((r) => ({
      date: r.date as string,
      foreign: num(r.foreign_net),
      trust: num(r.trust_net),
      dealer: num(r.dealer_net),
      margin: num(r.margin_balance),
      short: num(r.short_balance),
    }))
    .reverse();
}
