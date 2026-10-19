import { parseTpexInstitutional, parseTpexMargin, parseTpexOtcDay, parseTpexValuation, type DayRow, type InstitutionalDay, type MarginDay, type ValuationDay } from '@zys/shared';
import { fetchJson } from './http';

/** 櫃買中心(上櫃股票)的盤後資料抓取。日期參數用民國年;回傳內容的日期對不上(來源還沒換成新的一天)就視為尚未公布。 */
const B = 'https://www.tpex.org.tw/web/stock';
const roc = (iso: string) => {
  const [y, m, d] = iso.split('-');
  return `${Number(y) - 1911}/${m}/${d}`;
};
const tableDate = (json: unknown) => (json as { tables?: { date?: string }[] })?.tables?.[0]?.date ?? null;

/** 上櫃每日收盤行情(日 K)。尚未公布回傳空陣列。 */
export async function fetchTpexDay(date: string): Promise<DayRow[]> {
  const r = parseTpexOtcDay(await fetchJson(`https://www.tpex.org.tw/www/zh-tw/afterTrading/otc?date=${encodeURIComponent(date.replaceAll('-', '/'))}&type=EW&response=json`));
  return r.date === date ? r.rows : [];
}

export async function fetchTpexInstitutional(date: string): Promise<Map<string, InstitutionalDay> | null> {
  const json = await fetchJson(`${B}/3insti/daily_trade/3itrade_hedge_result.php?l=zh-tw&o=json&se=EW&t=D&d=${roc(date)}`);
  return tableDate(json) === roc(date) ? parseTpexInstitutional(json) : null;
}

export async function fetchTpexMargin(date: string): Promise<Map<string, MarginDay> | null> {
  const json = await fetchJson(`${B}/margin_trading/margin_balance/margin_bal_result.php?l=zh-tw&o=json&d=${roc(date)}`);
  return tableDate(json) === roc(date) ? parseTpexMargin(json) : null;
}

export async function fetchTpexValuation(date: string): Promise<Map<string, ValuationDay> | null> {
  const json = await fetchJson(`${B}/aftertrading/peratio_analysis/pera_result.php?l=zh-tw&o=json&d=${roc(date)}`);
  return tableDate(json) === roc(date) ? parseTpexValuation(json) : null;
}

/** 上櫃公司基本資料(櫃買 openapi)。 */
export const TPEX_COMPANIES_URL = 'https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap03_O';
