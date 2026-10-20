import { db } from './db';

/**
 * 估算資料庫各資料表的大小。方法:取每張表的總筆數 × 抽樣 200 筆的平均資料長度 × 1.4(索引與資料庫內部開銷的粗略係數)。
 * 這是估計值,不是精確數字;精確的總用量請看 Supabase 後台 Project Settings → Usage。
 * 用法:npm run storage-report -w @zys/worker
 */
const TABLES = [
  'daily_bars', 'indicators_daily', 'signals_daily', 'chips_daily', 'valuation_daily', 'monthly_revenue', 'eps_quarterly',
  'target_price', 'quotes_live', 'pattern_stats', 'company_basic', 'company_subsidiaries', 'company_profile', 'stocks',
  'orders', 'positions', 'accounts', 'equity_snapshots', 'trade_reviews', 'profiles', 'watch_heartbeats', 'job_runs',
];
const FREE_LIMIT_MB = 500;
const OVERHEAD = 1.4;

const rows: { table: string; n: number; avg: number; mb: number }[] = [];
for (const t of TABLES) {
  const { count, error } = await db.from(t).select('*', { count: 'exact', head: true });
  if (error) {
    console.log(`${t}:讀取失敗(${error.message})`);
    continue;
  }
  const n = count ?? 0;
  let avg = 0;
  if (n > 0) {
    const { data } = await db.from(t).select('*').limit(200);
    const sample = data ?? [];
    avg = sample.length ? sample.reduce((s, r) => s + JSON.stringify(r).length, 0) / sample.length : 0;
  }
  rows.push({ table: t, n, avg, mb: (n * avg * OVERHEAD) / 1024 / 1024 });
}

rows.sort((a, b) => b.mb - a.mb);
console.log('資料表                    筆數      平均每筆    估計大小');
for (const r of rows) {
  console.log(`${r.table.padEnd(22)} ${String(r.n).padStart(8)}  ${String(Math.round(r.avg)).padStart(7)} B  ${r.mb.toFixed(2).padStart(8)} MB`);
}
const total = rows.reduce((s, r) => s + r.mb, 0);
console.log(`\n合計約 ${total.toFixed(1)} MB,約佔免費額度 ${FREE_LIMIT_MB} MB 的 ${((total / FREE_LIMIT_MB) * 100).toFixed(1)}%(不含 Supabase 系統表與登入資料)`);
