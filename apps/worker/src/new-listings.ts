import { INDUSTRY_NAMES, parseTpexCompanies, taipeiParts } from '@zys/shared';
import { computeAndStore } from './compute';
import { db } from './db';
import { selectAll } from './db-util';
import { backfillStock } from './history';
import { fetchJson } from './http';
import { TPEX_COMPANIES_URL } from './tpex-data';

type Company = { 公司代號: string; 公司簡稱: string; 產業別: string };

/**
 * 每天檢查證交所與櫃買的上市、上櫃公司清單,有清單裡還沒收錄的 4 碼代號就自動加入:
 * 先設為「未啟用」→ 補日 K 與指標、重算訊號 → 啟用(補資料中途失敗就維持未啟用,不會出現半套的股票頁)。
 * 三大法人、融資融券、估值與月營收由每天的例行工作從下一次起補上。
 * 不收 ETF、存託憑證與興櫃(代號不是 4 碼);已收錄的不會動。
 */
export async function runNewListings(): Promise<{ added: string[]; failed: string[] }> {
  const twse = ((await fetchJson('https://openapi.twse.com.tw/v1/opendata/t187ap03_L')) as Company[]).filter((c) => /^\d{4}$/.test(c.公司代號));
  const tpex = parseTpexCompanies(await fetchJson(TPEX_COMPANIES_URL));
  // 保險:清單明顯太短代表來源格式改了,不要動資料
  if (twse.length < 800) throw new Error(`上市公司清單只有 ${twse.length} 筆,格式可能改了`);
  if (tpex.size < 500) throw new Error(`上櫃公司清單只有 ${tpex.size} 筆,格式可能改了`);

  const existing = new Set((await selectAll<{ code: string }>((a, b) => db.from('stocks').select('code').order('code').range(a, b))).map((s) => s.code));
  const fresh: { code: string; name: string; market: 'tse' | 'otc'; industry: string | null }[] = [
    ...twse.filter((c) => !existing.has(c.公司代號)).map((c) => ({ code: c.公司代號, name: c.公司簡稱, market: 'tse' as const, industry: INDUSTRY_NAMES[c.產業別] ?? null })),
    ...[...tpex].filter(([code]) => !existing.has(code)).map(([code, c]) => ({ code, name: c.name, market: 'otc' as const, industry: INDUSTRY_NAMES[c.industry] ?? null })),
  ];
  if (fresh.length === 0) return { added: [], failed: [] };
  // 一次新增太多(例如來源格式變了)很可疑,不自動處理
  if (fresh.length > 30) throw new Error(`一次有 ${fresh.length} 檔新公司,數量異常,請人工確認後用 add-stocks 或 add-all-otc 處理`);

  const { error } = await db.from('stocks').upsert(
    fresh.map((f) => ({ code: f.code, name: f.name, market: f.market, industry: f.industry, is_etf: false, is_active: false })),
    { ignoreDuplicates: true },
  );
  if (error) throw new Error(`新增股票失敗: ${error.message}`);

  const today = taipeiParts().date;
  const added: string[] = [];
  const failed: string[] = [];
  for (const f of fresh) {
    try {
      await backfillStock(f.code, f.market, today);
      await computeAndStore(f.code);
      const { error: e2 } = await db.from('stocks').update({ is_active: true }).eq('code', f.code);
      if (e2) throw new Error(e2.message);
      added.push(`${f.code}${f.name}`);
    } catch (e) {
      console.error(`${f.code} ${f.name} 新增失敗:`, e instanceof Error ? e.message : e);
      failed.push(`${f.code}${f.name}`);
    }
  }
  return { added, failed };
}
