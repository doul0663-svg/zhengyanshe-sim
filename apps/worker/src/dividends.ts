import { parseTpexExNotice, parseTwseDividends, parseTwseExNotice } from '@zys/shared';
import { db } from './db';
import { fetchJson } from './http';

/**
 * 股利與除權息(官方資料):
 * - 證交所 t187ap45_L:上市公司股利分派情形(董事會、股東會決議的現金股利與配股)。
 * - 證交所 TWT48U_ALL、櫃買 tpex_exright_prepost:除權除息預告。
 * 上櫃公司的股利分派決議目前沒有可讀取的官方開放資料(請見公開資訊觀測站)。
 * 官方每次只給目前有效的資料,所以用 upsert 逐次累積成歷史。任何一個來源失敗不影響其他來源。
 */
export async function runDividendsUpdate(): Promise<{ dividends: number; notices: number; errors: string[] }> {
  const errors: string[] = [];
  let dividends = 0;
  let notices = 0;

  try {
    const rows = parseTwseDividends(await fetchJson('https://openapi.twse.com.tw/v1/opendata/t187ap45_L'));
    const payload = rows.map((r) => ({ code: r.code, dividend_year: r.dividendYear, period: r.period, term: r.term, status: r.status, board_date: r.boardDate, agm_date: r.agmDate, cash: r.cash, stock: r.stock, updated_at: new Date().toISOString() }));
    for (let i = 0; i < payload.length; i += 500) {
      const { error } = await db.from('dividends').upsert(payload.slice(i, i + 500), { onConflict: 'code,dividend_year,period,term' });
      if (error) throw new Error(error.message);
    }
    dividends = payload.length;
  } catch (e) {
    errors.push(`股利分派:${e instanceof Error ? e.message : e}`);
  }

  const noticeRows = [];
  try {
    noticeRows.push(...parseTwseExNotice(await fetchJson('https://openapi.twse.com.tw/v1/exchangeReport/TWT48U_ALL')));
  } catch (e) {
    errors.push(`證交所除權息預告:${e instanceof Error ? e.message : e}`);
  }
  try {
    noticeRows.push(...parseTpexExNotice(await fetchJson('https://www.tpex.org.tw/openapi/v1/tpex_exright_prepost')));
  } catch (e) {
    errors.push(`櫃買除權息預告:${e instanceof Error ? e.message : e}`);
  }
  if (noticeRows.length > 0) {
    try {
      const payload = noticeRows.map((n) => ({ code: n.code, ex_date: n.exDate, kind: n.kind, cash: n.cash, stock_ratio: n.stockRatio }));
      for (let i = 0; i < payload.length; i += 500) {
        const { error } = await db.from('ex_dividend_notice').upsert(payload.slice(i, i + 500), { onConflict: 'code,ex_date' });
        if (error) throw new Error(error.message);
      }
      notices = payload.length;
    } catch (e) {
      errors.push(`除權息預告寫入:${e instanceof Error ? e.message : e}`);
    }
  }
  return { dividends, notices, errors };
}
