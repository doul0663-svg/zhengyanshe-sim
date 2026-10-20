import { parseCompanyBasicTpex, parseCompanyBasicTwse, type CompanyBasic } from '@zys/shared';
import { db } from './db';
import { fetchJson } from './http';

/**
 * 同步全市場公司基本資料(證交所與櫃買 OpenAPI)→ company_basic。每週跑一次。
 *  上市:https://openapi.twse.com.tw/v1/opendata/t187ap03_L
 *  上櫃:https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap03_O
 * 已下市的公司不刪(保留歷史),只更新來源還有的。
 */
export async function runCompanyBasicSync(): Promise<{ twse: number; tpex: number }> {
  const twse = parseCompanyBasicTwse(await fetchJson('https://openapi.twse.com.tw/v1/opendata/t187ap03_L'));
  const tpex = parseCompanyBasicTpex(await fetchJson('https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap03_O'));
  // 保險:筆數明顯太少代表來源格式改了,不要寫入
  if (twse.length < 800) throw new Error(`上市公司基本資料只有 ${twse.length} 筆,格式可能改了`);
  if (tpex.length < 600) throw new Error(`上櫃公司基本資料只有 ${tpex.length} 筆,格式可能改了`);

  const now = new Date().toISOString();
  const rows = new Map<string, CompanyBasic & { updated_at: string }>();
  for (const r of [...twse, ...tpex]) rows.set(r.stock_id, { ...r, updated_at: now });
  const list = [...rows.values()];
  for (let i = 0; i < list.length; i += 500) {
    const { error } = await db.from('company_basic').upsert(list.slice(i, i + 500), { onConflict: 'stock_id' });
    if (error) throw new Error(`寫入 company_basic 失敗: ${error.message}`);
  }
  return { twse: twse.length, tpex: tpex.length };
}
