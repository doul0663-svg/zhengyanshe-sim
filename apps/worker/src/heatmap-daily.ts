import { buildHeatStocks, encodeHeat, parseCompanyIndustry, parseHeatDayAll } from '@zys/shared';
import { db } from './db';
import { fetchInstitutional } from './chips-data';
import { fetchJson } from './http';

const DAY_ALL = 'https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL';
const COMPANIES = 'https://openapi.twse.com.tw/v1/opendata/t187ap03_L';
const KEEP_DAYS = 14;

let companiesCache: { day: string; map: ReturnType<typeof parseCompanyIndustry> } | null = null;

/**
 * 更新全市場熱力圖(證交所 STOCK_DAY_ALL + 上市公司產業別 + T86 法人買賣超)。
 * expectDate 有給時,來源的資料日期不是該日(還沒公布今天的)就回傳 ready=false。
 * 法人買賣超約 16:00 後才公布:沒有時先存價量,之後重跑同一天會補上(inst=true 表示法人資料已包含)。
 */
export async function runHeatmapUpdate(expectDate?: string): Promise<{ ready: boolean; inst: boolean; count: number; date: string | null }> {
  const day = parseHeatDayAll(await fetchJson(DAY_ALL));
  if (!day.date || (expectDate && day.date !== expectDate)) return { ready: false, inst: false, count: 0, date: day.date };

  if (!companiesCache || companiesCache.day !== day.date) {
    const map = parseCompanyIndustry(await fetchJson(COMPANIES));
    if (map.size < 500) throw new Error(`上市公司清單只有 ${map.size} 筆,格式可能改了`);
    companiesCache = { day: day.date, map };
  }
  const inst = await fetchInstitutional(day.date);
  const stocks = buildHeatStocks(day.rows, companiesCache.map, inst);
  if (stocks.length < 500) throw new Error(`熱力圖只組出 ${stocks.length} 檔股票,資料可能不完整`);

  const { error } = await db.from('market_heatmap').upsert({ date: day.date, stocks: encodeHeat(stocks), computed_at: new Date().toISOString() });
  if (error) throw new Error(`market_heatmap 寫入失敗: ${error.message}`);

  const cutoff = new Date(new Date(`${day.date}T00:00:00Z`).getTime() - KEEP_DAYS * 86_400_000).toISOString().slice(0, 10);
  await db.from('market_heatmap').delete().lt('date', cutoff);
  return { ready: true, inst: inst !== null, count: stocks.length, date: day.date };
}
