import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { INDUSTRY_NAMES, lastMonths, parseMiIndexDay, taipeiParts } from '@zys/shared';
import { fetchInstitutional, fetchMarginDay, upsertChips } from './chips-data';
import { computeMany, upsertBarsBulk } from './compute';
import { db } from './db';
import { selectAll } from './db-util';
import { fetchMopsRevenue, fetchRevenueLatest, fetchValuationDay, updateEpsLatest, upsertRevenue, upsertValuation } from './fundamentals-data';
import { fetchJson } from './http';

/**
 * 一次性:把「全部上市公司」加進清單並補齊近一年的資料。可以中斷後重跑(進度記在 apps/worker/.progress)。
 * 用法:npm run add-all-listed -w @zys/worker            (正式執行)
 *       npm run add-all-listed -w @zys/worker -- --dry   (只列出會新增幾檔,不寫入)
 *
 * 流程:
 *  1. 新增股票(先設為「未啟用」,資料補齊、指標算完之後才啟用,所以過程中不會影響網站與每日更新)。
 *  2. 逐個交易日補:全市場收盤行情(日 K)、三大法人、融資融券、本益比等估值。每個交易日 4 次請求、間隔 3 秒,約 260 天 ≈ 1 小時。
 *  3. 月營收與 EPS。
 *  4. 全部重算指標與訊號(併發 8)。
 *  5. 啟用。
 * 注意:這段期間不要同時跑其他會打證交所的程式(節流是各程式獨立的)。
 */
const DRY = process.argv.includes('--dry');
const today = taipeiParts().date;
const progressFile = join(process.cwd(), '.progress', 'add-all-listed.json');
type Progress = { dates: Record<string, { bars?: boolean; chips?: boolean; val?: boolean }>; revenue?: boolean; computed?: boolean };
const loadProgress = (): Progress => (existsSync(progressFile) ? JSON.parse(readFileSync(progressFile, 'utf8')) : { dates: {} });
const saveProgress = (p: Progress) => {
  mkdirSync(join(process.cwd(), '.progress'), { recursive: true });
  writeFileSync(progressFile, JSON.stringify(p));
};
const log = (...a: unknown[]) => console.log(new Date().toLocaleTimeString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false }), ...a);

// ── 1. 新增股票(未啟用) ──
type Company = { 公司代號: string; 公司簡稱: string; 產業別: string };
const companies = (await fetchJson('https://openapi.twse.com.tw/v1/opendata/t187ap03_L')) as Company[];
const universe = companies.filter((c) => /^\d{4}$/.test(c.公司代號));
const existing = new Set((await selectAll<{ code: string }>((a, b) => db.from('stocks').select('code').order('code').range(a, b))).map((s) => s.code));
const fresh = universe.filter((c) => !existing.has(c.公司代號));
log(`上市公司 ${universe.length} 家(4 碼代號),已在清單 ${universe.length - fresh.length} 檔,要新增 ${fresh.length} 檔`);
if (DRY) process.exit(0);

for (let i = 0; i < fresh.length; i += 200) {
  const { error } = await db.from('stocks').upsert(
    fresh.slice(i, i + 200).map((c) => ({ code: c.公司代號, name: c.公司簡稱, market: 'tse', industry: INDUSTRY_NAMES[c.產業別] ?? null, is_etf: false, is_active: false })),
    { ignoreDuplicates: true },
  );
  if (error) throw new Error(`新增股票失敗: ${error.message}`);
}
// 本次要補資料的股票 = 還沒啟用的上市公司(重跑時也能接續)
const pending = await selectAll<{ code: string }>((a, b) => db.from('stocks').select('code').eq('is_active', false).eq('market', 'tse').order('code').range(a, b));
const wanted = new Set(pending.map((s) => s.code).filter((c) => universe.some((u) => u.公司代號 === c)));
log(`待補資料(未啟用)的股票:${wanted.size} 檔`);
if (wanted.size === 0) {
  log('沒有需要處理的股票');
  process.exit(0);
}

// ── 2. 逐日補資料 ──
const dateRows = await selectAll<{ date: string }>((a, b) => db.from('daily_bars').select('date').eq('code', '2330').order('date', { ascending: false }).range(a, b));
const dates = dateRows.map((d) => d.date).slice(0, 260);
const progress = loadProgress();
let n = 0;
let failures = 0;
for (const d of dates) {
  const st = (progress.dates[d] ??= {});
  if (st.bars && st.chips && st.val) continue;
  const compact = d.replaceAll('-', '');
  try {
    if (!st.bars) {
      const day = parseMiIndexDay(await fetchJson(`https://www.twse.com.tw/rwd/zh/afterTrading/MI_INDEX?date=${compact}&type=ALLBUT0999&response=json`));
      if (day.date !== d) throw new Error(`MI_INDEX 回傳的日期是 ${day.date},不是 ${d}`);
      await upsertBarsBulk(day.rows.filter((r) => wanted.has(r.code)).map((r) => ({ code: r.code, ...r.bar })));
      st.bars = true;
    }
    if (!st.chips) {
      const inst = await fetchInstitutional(d);
      const margin = await fetchMarginDay(d);
      await upsertChips(d, wanted, inst, margin);
      st.chips = true;
    }
    if (!st.val) {
      const val = await fetchValuationDay(d);
      if (val) await upsertValuation(d, wanted, val);
      st.val = true;
    }
  } catch (e) {
    failures++;
    log(`❌ ${d} 失敗(之後重跑會接續):`, e instanceof Error ? e.message : e);
  }
  saveProgress(progress);
  if (++n % 10 === 0) log(`已處理 ${n} 天(最近:${d})`);
}
log(`逐日補資料結束:失敗 ${failures} 天`);
if (failures > 0) {
  log('有失敗的日期,請重新執行同一個指令補齊後再繼續(不會重複已完成的部分)。');
  process.exit(1);
}

// ── 3. 月營收與 EPS ──
if (!progress.revenue) {
  for (const { y, m } of lastMonths(today, 14)) {
    const ym = `${y}-${String(m).padStart(2, '0')}`;
    const map = await fetchMopsRevenue(y, m);
    if (map) log(`${ym} 月營收:${await upsertRevenue(ym, wanted, map)} 檔`);
  }
  const latest = await fetchRevenueLatest();
  const byMonth = new Map<string, Map<string, (typeof latest extends Map<string, infer V> ? V : never)>>();
  for (const [code, r] of latest) {
    if (!byMonth.has(r.yearMonth)) byMonth.set(r.yearMonth, new Map());
    byMonth.get(r.yearMonth)!.set(code, r);
  }
  for (const [ym, map] of byMonth) log(`${ym}(最新)月營收:${await upsertRevenue(ym, wanted, map)} 檔`);
  try {
    log(`EPS:寫入 ${await updateEpsLatest(wanted)} 檔`);
  } catch (e) {
    log('EPS 略過:', e instanceof Error ? e.message : e);
  }
  progress.revenue = true;
  saveProgress(progress);
}

// ── 4. 重算全部指標與訊號 ──
if (!progress.computed) {
  const codes = [...wanted];
  log(`開始重算 ${codes.length} 檔的指標與訊號(併發 8)…`);
  const { done, failed } = await computeMany(codes, 8);
  log(`重算完成:成功 ${done} 檔,失敗 ${failed.length} 檔`, failed.slice(0, 5).map((f) => `${f.code}:${f.message}`));
  if (failed.length > 0) process.exit(1);
  progress.computed = true;
  saveProgress(progress);
}

// ── 5. 啟用 ──
const list = [...wanted];
for (let i = 0; i < list.length; i += 200) {
  const { error } = await db.from('stocks').update({ is_active: true }).in('code', list.slice(i, i + 200));
  if (error) throw new Error(`啟用股票失敗: ${error.message}`);
}
log(`✅ 完成:已啟用 ${list.length} 檔。建議接著執行 npm run storage-report -w @zys/worker 看資料庫用量。`);
