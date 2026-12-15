// 統計每個技術訊號出現後 10 個交易日的漲跌，寫進 apps/web/src/lib/signal-stats.ts（練習區揭曉答案時用）
// 用法：在專案根目錄執行 npx tsx --env-file=.env scripts/signal-stats.mjs（資料累積更多後可重跑，數字會更新）
import fs from 'node:fs';
import { findSignals, SIGNALS, HORIZON } from '../apps/web/src/lib/signals.ts';

const SB = process.env.SUPABASE_URL, KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const H = { apikey: KEY, Authorization: `Bearer ${KEY}` };
const get = async (q) => {
  for (let t = 0; t < 4; t++) {
    const r = await fetch(`${SB}/rest/v1/${q}`, { headers: H });
    if (r.ok) return r.json();
    await new Promise((s) => setTimeout(s, 1000 * (t + 1)));
  }
  throw new Error('讀取失敗 ' + q.slice(0, 60));
};

const last = (await get('daily_bars?select=date&order=date.desc&limit=1'))[0].date;
const codes = (await get(`daily_bars?select=code&date=eq.${last}&limit=5000`)).map((r) => r.code);
console.log('最新日期', last, '股票數', codes.length);

const MIN_VOL = 500; // 平均成交量至少 500 張，太冷門的股票不算
const rets = Object.fromEntries(SIGNALS.map((s) => [s.id, []]));
const base = [];
let used = 0, first = '9999';
let done = 0;
async function one(code) {
  const rows = await get(`daily_bars?select=date,open,high,low,close,volume&code=eq.${code}&order=date.asc&limit=1000`);
  done++;
  if (done % 200 === 0) console.log('  進度', done, '/', codes.length);
  if (rows.length < 80) return;
  const b = rows.map((r) => ({ o: +r.open, h: +r.high, l: +r.low, c: +r.close, v: +(r.volume ?? 0) }));
  if (b.some((x) => !(x.c > 0) || !(x.h > 0) || !(x.l > 0) || !(x.o > 0))) return;
  if (b.reduce((s, x) => s + x.v, 0) / b.length < MIN_VOL) return;
  used++;
  if (rows[0].date < first) first = rows[0].date;
  const sig = findSignals(b).hits;
  const end = b.length - HORIZON;
  for (const s of SIGNALS) for (const i of sig[s.id]) if (i < end) rets[s.id].push(b[i + HORIZON].c / b[i].c - 1);
  for (let i = 30; i < end; i++) base.push(b[i + HORIZON].c / b[i].c - 1);
}
const queue = [...codes];
await Promise.all(Array.from({ length: 8 }, async () => { while (queue.length) await one(queue.shift()); }));

const sum = (a) => {
  const s = [...a].sort((x, y) => x - y);
  return { n: a.length, up: +(a.filter((x) => x > 0).length / a.length * 100).toFixed(1), avg: +(a.reduce((p, x) => p + x, 0) / a.length * 100).toFixed(2), med: +(s[Math.floor(s.length / 2)] * 100).toFixed(2) };
};
const out = { from: first, to: last, stocks: used, horizon: HORIZON, base: sum(base), signals: Object.fromEntries(SIGNALS.map((s) => [s.id, sum(rets[s.id])])) };
console.log(JSON.stringify(out, null, 1));
fs.writeFileSync(new URL('../apps/web/src/lib/signal-stats.ts', import.meta.url),
  `/** 由 scripts/signal-stats.mjs 自動產生，請不要手改。每個訊號出現後 ${HORIZON} 個交易日的漲跌統計（up：上漲比例 %、avg／med：平均／中位數報酬 %）。 */\n` +
  `export const SIGNAL_STATS = ${JSON.stringify(out, null, 2)} as const;\n`);
console.log('已寫入 signal-stats.ts');
