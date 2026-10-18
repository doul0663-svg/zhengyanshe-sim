import { INDUSTRY_NAMES, lastMonths, taipeiParts } from '@zys/shared';
import { fetchInstitutional, fetchMarginDay, upsertChips } from './chips-data';
import { computeAndStore } from './compute';
import { db } from './db';
import {
  fetchMopsRevenue,
  fetchRevenueLatest,
  fetchValuationDay,
  updateEpsLatest,
  upsertRevenue,
  upsertValuation,
} from './fundamentals-data';
import { backfillStock } from './history';
import { fetchJson } from './http';

/**
 * 把指定的上市股票加入清單,並一次補齊全部資料:日 K 與技術指標、近一年三大法人與融資融券、本益比等估值、月營收、EPS,
 * 最後重算訊號。可以中斷後重跑(已有的資料會略過)。
 * 用法:npm run add-stocks -w @zys/worker -- 1519 3533 6515
 * 注意:只支援上市股票(代號必須在證交所上市公司清單裡)。每個交易日要 3 次請求、間隔 3 秒,約 252 天 ≈ 40 分鐘。
 * 這段期間不要同時跑其他會打證交所的程式,否則會繞過各自的 3 秒節流。
 */
const codes = process.argv.slice(2).filter((a) => /^\d{4,6}$/.test(a));
if (codes.length === 0) {
  console.error('請提供股票代號,例如:npm run add-stocks -w @zys/worker -- 1519 3533 6515');
  process.exit(2);
}

type Company = { 公司代號: string; 公司簡稱: string; 產業別: string };
const companies = (await fetchJson('https://openapi.twse.com.tw/v1/opendata/t187ap03_L')) as Company[];
const today = taipeiParts().date;

// 1. 加入股票清單
const found: { code: string; name: string; industry: string | null }[] = [];
for (const code of codes) {
  const c = companies.find((x) => x.公司代號 === code);
  if (!c) {
    console.error(`❌ ${code} 不在證交所上市公司清單(可能是上櫃或興櫃,目前只支援上市),略過`);
    continue;
  }
  found.push({ code, name: c.公司簡稱, industry: INDUSTRY_NAMES[c.產業別] ?? null });
}
if (found.length === 0) process.exit(1);
const { error: insErr } = await db.from('stocks').upsert(found.map((f) => ({ code: f.code, name: f.name, market: 'tse', industry: f.industry, is_etf: false, is_active: true })));
if (insErr) throw insErr;
console.log('已加入清單:', found.map((f) => `${f.code} ${f.name}(${f.industry ?? '—'})`).join('、'));
const wanted = new Set(found.map((f) => f.code));

// 2. 日 K 與指標
for (const f of found) {
  const { count } = await db.from('daily_bars').select('*', { count: 'exact', head: true }).eq('code', f.code);
  if ((count ?? 0) >= 200) {
    console.log(`${f.code} 已有 ${count} 根日 K,略過`);
    continue;
  }
  await backfillStock(f.code, 'tse', today);
  console.log(`${f.code} 日 K 與指標完成`);
}

// 3. 月營收(近 14 個月)與最新月
for (const { y, m } of lastMonths(today, 14)) {
  const ym = `${y}-${String(m).padStart(2, '0')}`;
  const map = await fetchMopsRevenue(y, m);
  if (!map) {
    console.log(`${ym}:觀測站尚無資料`);
    continue;
  }
  console.log(`${ym} 月營收:${await upsertRevenue(ym, wanted, map)} 檔`);
}
const latest = await fetchRevenueLatest();
const byMonth = new Map<string, Map<string, (typeof latest extends Map<string, infer V> ? V : never)>>();
for (const [code, r] of latest) {
  if (!byMonth.has(r.yearMonth)) byMonth.set(r.yearMonth, new Map());
  byMonth.get(r.yearMonth)!.set(code, r);
}
for (const [ym, map] of byMonth) console.log(`${ym}(證交所最新)月營收:${await upsertRevenue(ym, wanted, map)} 檔`);

// 4. 逐日:三大法人、融資融券、本益比(交易日以 2330 的日 K 日期為準)
const { data: dates, error } = await db.from('daily_bars').select('date').eq('code', '2330').order('date', { ascending: false }).limit(260);
if (error) throw error;
let done = 0;
for (const { date } of dates ?? []) {
  const d = date as string;
  const [c, v] = await Promise.all([
    db.from('chips_daily').select('code', { count: 'exact', head: true }).eq('date', d).in('code', [...wanted]).not('foreign_net', 'is', null),
    db.from('valuation_daily').select('code', { count: 'exact', head: true }).eq('date', d).in('code', [...wanted]),
  ]);
  if ((c.count ?? 0) >= wanted.size && (v.count ?? 0) >= wanted.size) continue; // 這天已經補齊
  try {
    const inst = await fetchInstitutional(d);
    const margin = await fetchMarginDay(d);
    await upsertChips(d, wanted, inst, margin);
    const val = await fetchValuationDay(d);
    if (val) await upsertValuation(d, wanted, val);
  } catch (e) {
    console.error(`${d} 失敗:`, e instanceof Error ? e.message : e);
  }
  done++;
  if (done % 10 === 0) console.log(`${d}:已補 ${done} 天`);
}

// 5. EPS 與重算訊號
try {
  console.log(`EPS:寫入 ${await updateEpsLatest(wanted)} 檔`);
} catch (e) {
  console.error('EPS 略過:', e instanceof Error ? e.message : e);
}
for (const f of found) {
  const r = await computeAndStore(f.code);
  console.log(`${f.code} ${f.name}:訊號重算完成(日 K ${r.bars} 根、訊號 ${r.signals} 個)`);
}
console.log('\n新增完成。');
