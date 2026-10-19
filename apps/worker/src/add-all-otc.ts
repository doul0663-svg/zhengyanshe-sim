import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { INDUSTRY_NAMES, parseTpexCompanies } from '@zys/shared';
import { upsertChips } from './chips-data';
import { computeMany, upsertBarsBulk } from './compute';
import { db } from './db';
import { selectAll } from './db-util';
import { upsertValuation } from './fundamentals-data';
import { fetchJson } from './http';
import { TPEX_COMPANIES_URL, fetchTpexDay, fetchTpexInstitutional, fetchTpexMargin, fetchTpexValuation } from './tpex-data';

/**
 * 一次性:把「全部上櫃公司」加進清單並補齊近一年的資料。可以中斷後重跑(進度記在 apps/worker/.progress)。
 * 用法:npm run add-all-otc -w @zys/worker            (正式執行)
 *       npm run add-all-otc -w @zys/worker -- --dry   (只估算用量與列出會新增幾檔,不寫入)
 *
 * 流程和 add-all-listed 相同:股票先設為「未啟用」,資料補齊、指標算完才啟用,過程中不影響網站與每日更新。
 * 這一版只補日 K、三大法人、融資融券、估值(月營收與 EPS 的上櫃來源之後再接,基本面分頁會顯示資料不足)。
 * 保險:開始前先估算補完後的資料庫用量,預估超過 430 MB 就不執行(免費額度 500 MB)。
 */
const DRY = process.argv.includes('--dry');
const progressFile = join(process.cwd(), '.progress', 'add-all-otc.json');
type Progress = { dates: Record<string, { bars?: boolean; chips?: boolean; val?: boolean }>; computed?: boolean };
const loadProgress = (): Progress => (existsSync(progressFile) ? JSON.parse(readFileSync(progressFile, 'utf8')) : { dates: {} });
const saveProgress = (p: Progress) => {
  mkdirSync(join(process.cwd(), '.progress'), { recursive: true });
  writeFileSync(progressFile, JSON.stringify(p));
};
const log = (...a: unknown[]) => console.log(new Date().toLocaleTimeString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false }), ...a);

// ── 1. 新增股票(未啟用) ──
const universe = parseTpexCompanies(await fetchJson(TPEX_COMPANIES_URL));
if (universe.size < 500) throw new Error(`上櫃公司清單只有 ${universe.size} 筆,格式可能改了`);
const existing = new Set((await selectAll<{ code: string }>((a, b) => db.from('stocks').select('code').order('code').range(a, b))).map((s) => s.code));
const fresh = [...universe].filter(([code]) => !existing.has(code));
log(`上櫃公司 ${universe.size} 家(4 碼代號),已在清單 ${universe.size - fresh.length} 檔,要新增 ${fresh.length} 檔`);

// 用量保險:每檔每天約 568 B(日 K + 指標 + 籌碼 + 估值),乘上 1.4 的開銷係數
const { count: barRows } = await db.from('daily_bars').select('code', { count: 'exact', head: true });
const projectedMb = (((barRows ?? 0) + fresh.length * 260) * 568 * 1.4) / 1024 / 1024 + 20;
log(`預估補完後資料庫約 ${projectedMb.toFixed(0)} MB(免費額度 500 MB,安全上限 430 MB)`);
if (projectedMb > 430) {
  log('預估會超過安全上限,停止。請先縮短保留期限或升級方案。');
  process.exit(1);
}
if (DRY) process.exit(0);

for (let i = 0; i < fresh.length; i += 200) {
  const { error } = await db.from('stocks').upsert(
    fresh.slice(i, i + 200).map(([code, c]) => ({ code, name: c.name, market: 'otc', industry: INDUSTRY_NAMES[c.industry] ?? null, is_etf: false, is_active: false })),
    { ignoreDuplicates: true },
  );
  if (error) throw new Error(`新增股票失敗: ${error.message}`);
}
const pending = await selectAll<{ code: string }>((a, b) => db.from('stocks').select('code').eq('is_active', false).eq('market', 'otc').order('code').range(a, b));
const wanted = new Set(pending.map((s) => s.code).filter((c) => universe.has(c)));
log(`待補資料(未啟用)的上櫃股票:${wanted.size} 檔`);
if (wanted.size === 0) {
  log('沒有需要處理的股票');
  process.exit(0);
}

// ── 2. 逐日補資料(交易日清單沿用台積電的日 K 日期) ──
const dateRows = await selectAll<{ date: string }>((a, b) => db.from('daily_bars').select('date').eq('code', '2330').order('date', { ascending: false }).range(a, b));
const dates = dateRows.map((d) => d.date).slice(0, 260);
const progress = loadProgress();
let n = 0;
let failures = 0;
for (const d of dates) {
  const st = (progress.dates[d] ??= {});
  if (st.bars && st.chips && st.val) continue;
  try {
    if (!st.bars) {
      const rows = await fetchTpexDay(d);
      if (rows.length === 0) throw new Error('上櫃日 K 沒有資料(日期不符或尚未公布)');
      await upsertBarsBulk(rows.filter((r) => wanted.has(r.code)).map((r) => ({ code: r.code, ...r.bar })));
      st.bars = true;
    }
    if (!st.chips) {
      const inst = await fetchTpexInstitutional(d);
      const margin = await fetchTpexMargin(d);
      await upsertChips(d, wanted, inst, margin);
      st.chips = true;
    }
    if (!st.val) {
      const val = await fetchTpexValuation(d);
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

// ── 3. 重算全部指標與訊號 ──
if (!progress.computed) {
  const codes = [...wanted];
  log(`開始重算 ${codes.length} 檔的指標與訊號(併發 8)…`);
  const { done, failed } = await computeMany(codes, 8);
  log(`重算完成:成功 ${done} 檔,失敗 ${failed.length} 檔`, failed.slice(0, 5).map((f) => `${f.code}:${f.message}`));
  if (failed.length > 0) process.exit(1);
  progress.computed = true;
  saveProgress(progress);
}

// ── 4. 啟用 ──
const list = [...wanted];
for (let i = 0; i < list.length; i += 200) {
  const { error } = await db.from('stocks').update({ is_active: true }).in('code', list.slice(i, i + 200));
  if (error) throw new Error(`啟用股票失敗: ${error.message}`);
}
log(`✅ 完成:已啟用 ${list.length} 檔上櫃股票。建議接著執行 npm run storage-report -w @zys/worker 看資料庫用量。`);
