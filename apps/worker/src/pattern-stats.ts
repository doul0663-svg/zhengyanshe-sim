import { chartStatKey, computeChartPatternStats, computePatternStats, type ChartPatternStatsResult, type PatternStatsResult } from '@zys/shared';
import { loadBars } from './compute';
import { db } from './db';
import { coreCodes } from './universe';

/** 以資料庫內所有啟用股票的日 K 計算型態歷史統計,寫入 pattern_stats(整批取代)。 */
export async function buildPatternStats(horizon = 5): Promise<PatternStatsResult> {
  // 型態統計只用核心股(直接用核心名單查詢,不會受單次查詢 1,000 列上限影響)
  const { data: stocks, error } = await db.from('stocks').select('code').eq('is_active', true).in('code', [...coreCodes()]).order('code');
  if (error) throw new Error(`讀取股票清單失敗: ${error.message}`);
  const all = [];
  for (const s of stocks ?? []) all.push(await loadBars(s.code as string));
  return computePatternStats(all, horizon);
}

/** 價格形態(W 底、頭肩等)的歷史統計。 */
export async function buildChartPatternStats(horizon = 10): Promise<ChartPatternStatsResult> {
  // 型態統計只用核心股(直接用核心名單查詢,不會受單次查詢 1,000 列上限影響)
  const { data: stocks, error } = await db.from('stocks').select('code').eq('is_active', true).in('code', [...coreCodes()]).order('code');
  if (error) throw new Error(`讀取股票清單失敗: ${error.message}`);
  const all = [];
  for (const s of stocks ?? []) all.push(await loadBars(s.code as string));
  return computeChartPatternStats(all, horizon);
}

/** 價格形態統計的 pattern_key 一律加上 "cp:" 前綴,和 K 線型態的統計分開,各自整批取代。 */
export async function storeChartPatternStats(r: ChartPatternStatsResult) {
  const rows = [
    { pattern_key: 'cp:_baseline', name: '所有交易日', direction: null, n: r.baseline.n, avg_ret: r.baseline.avgRet, up_rate: r.baseline.upRate, horizon: r.horizon, stocks: r.stocks },
    ...r.patterns.map((p) => ({ pattern_key: chartStatKey(p.key, p.direction), name: p.name, direction: p.direction, n: p.n, avg_ret: p.avgRet, up_rate: p.upRate, horizon: r.horizon, stocks: r.stocks })),
  ];
  const { error: delErr } = await db.from('pattern_stats').delete().like('pattern_key', 'cp:%');
  if (delErr) throw new Error(`清除舊價格形態統計失敗: ${delErr.message}`);
  const { error } = await db.from('pattern_stats').insert(rows.map((x) => ({ ...x, computed_at: new Date().toISOString() })));
  if (error) throw new Error(`寫入價格形態統計失敗: ${error.message}`);
}

export async function storePatternStats(r: PatternStatsResult) {
  const rows = [
    { pattern_key: '_baseline', name: '所有交易日', direction: null, n: r.baseline.n, avg_ret: r.baseline.avgRet, up_rate: r.baseline.upRate, horizon: r.horizon, stocks: r.stocks },
    ...r.patterns.map((p) => ({ pattern_key: p.key, name: p.name, direction: p.direction, n: p.n, avg_ret: p.avgRet, up_rate: p.upRate, horizon: r.horizon, stocks: r.stocks })),
  ];
  const { error: delErr } = await db.from('pattern_stats').delete().not('pattern_key', 'like', 'cp:%');
  if (delErr) throw new Error(`清除舊統計失敗: ${delErr.message}`);
  const { error } = await db.from('pattern_stats').insert(rows.map((x) => ({ ...x, computed_at: new Date().toISOString() })));
  if (error) throw new Error(`寫入統計失敗: ${error.message}`);
}

// 直接執行:npm run pattern-stats [-- --dry]  (--dry 只印出結果,不寫入資料庫)
if (process.argv[1]?.endsWith('pattern-stats.ts')) {
  const dry = process.argv.includes('--dry');
  const r = await buildPatternStats();
  const pct = (x: number) => `${x > 0 ? '+' : ''}${x.toFixed(2)}%`;
  console.log(`統計範圍:${r.stocks} 檔股票,出現後 ${r.horizon} 個交易日`);
  console.log(`基準(所有交易日): ${r.baseline.n} 天,平均 ${pct(r.baseline.avgRet)},上漲比例 ${(r.baseline.upRate * 100).toFixed(1)}%\n`);
  console.log('型態            方向   次數   平均報酬   上漲比例');
  for (const p of r.patterns) {
    console.log(`${p.name.padEnd(8, '　')} ${p.direction}   ${String(p.n).padStart(5)}   ${pct(p.avgRet).padStart(8)}   ${(p.upRate * 100).toFixed(1).padStart(5)}%${p.n < 30 ? '  ← 樣本少' : ''}`);
  }
  const cp = await buildChartPatternStats();
  console.log(`\n價格形態(以突破當天為事件,之後 ${cp.horizon} 個交易日;基準 ${cp.baseline.n} 天,平均 ${pct(cp.baseline.avgRet)},上漲 ${(cp.baseline.upRate * 100).toFixed(1)}%)`);
  console.log('形態            方向   次數   平均報酬   上漲比例');
  for (const p of cp.patterns) {
    console.log(`${p.name.padEnd(10, '　')} ${p.direction}   ${String(p.n).padStart(5)}   ${pct(p.avgRet).padStart(8)}   ${(p.upRate * 100).toFixed(1).padStart(5)}%${p.n < 30 ? '  ← 樣本少' : ''}`);
  }
  if (!dry) {
    await storePatternStats(r);
    await storeChartPatternStats(cp);
    console.log('\n已寫入 pattern_stats(K 線型態與價格形態)');
  }
}
