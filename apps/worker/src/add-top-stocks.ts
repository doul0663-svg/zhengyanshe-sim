import { parseTwseDayAll, taipeiParts } from '@zys/shared';
import { db } from './db';
import { backfillStock } from './history';
import { fetchJson } from './http';

/**
 * 依市值挑出上市「權值股」加入股票清單,並回補歷史日 K。
 * 市值 = 已發行普通股數 × 最新收盤價(僅 4 碼代號的上市普通股,不含 ETF)。
 * 用法:npm run add-top -w @zys/worker -- 50        (取市值前 50 名,預設 50)
 *       npm run add-top -w @zys/worker -- 50 --list (只列出名單,不寫入)
 */
const INDUSTRY: Record<string, string> = {
  '01': '水泥工業', '02': '食品工業', '03': '塑膠工業', '04': '紡織纖維', '05': '電機機械', '06': '電器電纜',
  '08': '玻璃陶瓷', '09': '造紙工業', '10': '鋼鐵工業', '11': '橡膠工業', '12': '汽車工業', '14': '建材營造',
  '15': '航運業', '16': '觀光餐旅', '17': '金融保險', '18': '貿易百貨', '20': '其他', '21': '化學工業',
  '22': '生技醫療', '23': '油電燃氣', '24': '半導體業', '25': '電腦及週邊設備業', '26': '光電業', '27': '通信網路業',
  '28': '電子零組件業', '29': '電子通路業', '30': '資訊服務業', '31': '其他電子業', '35': '綠能環保', '36': '數位雲端',
  '37': '運動休閒', '38': '居家生活',
};

const args = process.argv.slice(2);
const listOnly = args.includes('--list');
const topN = Number(args.find((a) => /^\d+$/.test(a)) ?? 50);

interface Company {
  公司代號: string;
  公司簡稱: string;
  產業別: string;
  已發行普通股數或TDR原股發行股數: string;
}

const companies = (await fetchJson('https://openapi.twse.com.tw/v1/opendata/t187ap03_L')) as Company[];
const prices = new Map(parseTwseDayAll(await fetchJson('https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL')).map((r) => [r.code, r.bar.close]));

const ranked = companies
  .filter((c) => /^\d{4}$/.test(c.公司代號) && prices.has(c.公司代號))
  .map((c) => ({
    code: c.公司代號,
    name: c.公司簡稱,
    industry: INDUSTRY[c.產業別] ?? null,
    cap: Number(c.已發行普通股數或TDR原股發行股數.replaceAll(',', '')) * prices.get(c.公司代號)!,
  }))
  .filter((c) => Number.isFinite(c.cap) && c.cap > 0)
  .sort((a, b) => b.cap - a.cap)
  .slice(0, topN);

console.log(`市值前 ${topN} 名(上市普通股):`);
ranked.forEach((r, i) =>
  console.log(`${String(i + 1).padStart(3)}. ${r.code} ${r.name.padEnd(8, '　')} ${(r.cap / 1e8).toLocaleString('zh-TW', { maximumFractionDigits: 0 }).padStart(9)} 億  ${r.industry ?? ''}`),
);
if (listOnly) process.exit(0);

const { data: existing } = await db.from('stocks').select('code');
const have = new Set((existing ?? []).map((s) => s.code as string));
const fresh = ranked.filter((r) => !have.has(r.code));
console.log(`\n已在清單 ${ranked.length - fresh.length} 檔,新增 ${fresh.length} 檔`);

if (fresh.length > 0) {
  const { error } = await db.from('stocks').upsert(
    fresh.map((r) => ({ code: r.code, name: r.name, market: 'tse', industry: r.industry, is_etf: false, is_active: true })),
  );
  if (error) throw error;
}

// 補上既有股票缺的產業別
for (const r of ranked.filter((r) => have.has(r.code) && r.industry)) {
  await db.from('stocks').update({ industry: r.industry }).eq('code', r.code).is('industry', null);
}

const today = taipeiParts().date;
let n = 0;
for (const r of ranked) {
  const { count } = await db.from('daily_bars').select('*', { count: 'exact', head: true }).eq('code', r.code);
  if ((count ?? 0) >= 200) continue;
  try {
    await backfillStock(r.code, 'tse', today);
  } catch (e) {
    console.error(`${r.code} 回補失敗:`, e instanceof Error ? e.message : e);
  }
  n++;
  console.log(`回補進度 ${n}/${fresh.length}`);
}
console.log('完成');
