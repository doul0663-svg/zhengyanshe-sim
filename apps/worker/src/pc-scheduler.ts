import { spawn } from 'node:child_process';
import { isWeekend, taipeiParts } from '@zys/shared';

/**
 * 電腦版收盤後排程(備援):GitHub 的排程常常延遲數小時甚至整個下午都沒有觸發(2026-10-19~20 實測),
 * 所以電腦開著時由這支程式在正確時間自己執行同樣的工作(run-job)。兩邊可以同時存在:
 * 每項工作做完會寫紀錄,另一邊看到「今天已經做過」就跳過,重複寫入也是 upsert,不會出錯。
 *
 * 用法:npm run pc-scheduler -w @zys/worker(電腦啟動後由 scripts/pc/start-ai-runner.cmd 自動啟動)
 * 時間規則(台北時間,平日;非交易日由 run-job 自己跳過):
 *  - 日 K、擴充層指標、加權指數、熱力圖:14:10 起,每 20 分鐘試一次,成功就當天不再試,到 23:30 為止
 *  - 三大法人:17:05 起;估值:17:35 起;融資融券:21:35 起;月營收與 EPS:每月 1–15 日 18:35 起
 *  - 期貨與總經:每天 06:10、08:10、15:20、17:20、19:20、21:20、23:20(不看交易日)
 *  - 美股指數:每天 07:10、08:10
 */
interface Rule {
  job: string;
  /** 起始分鐘(從 00:00 算起)與結束分鐘 */
  from: number;
  to: number;
  weekdayOnly: boolean;
  /** 成功後當天不再執行 */
  untilDone: boolean;
  /** 固定時間點(分鐘),untilDone 為 false 時用;每個時間點只執行一次 */
  at?: number[];
}

const hm = (h: number, m = 0) => h * 60 + m;
const RULES: Rule[] = [
  { job: 'daily', from: hm(14, 10), to: hm(23, 30), weekdayOnly: true, untilDone: true },
  { job: 'extended', from: hm(14, 30), to: hm(23, 30), weekdayOnly: true, untilDone: true },
  { job: 'index', from: hm(14, 5), to: hm(23, 30), weekdayOnly: true, untilDone: true },
  { job: 'heatmap', from: hm(14, 10), to: hm(23, 30), weekdayOnly: true, untilDone: true },
  { job: 'chips-institutional', from: hm(17, 5), to: hm(23, 30), weekdayOnly: true, untilDone: true },
  { job: 'market-flows', from: hm(16, 40), to: hm(23, 30), weekdayOnly: true, untilDone: true },
  { job: 'valuation', from: hm(17, 35), to: hm(23, 30), weekdayOnly: true, untilDone: true },
  { job: 'chips-margin', from: hm(21, 35), to: hm(23, 55), weekdayOnly: true, untilDone: true },
  { job: 'market-margin', from: hm(21, 35), to: hm(23, 55), weekdayOnly: true, untilDone: true },
  { job: 'daytrade-sbl', from: hm(21, 35), to: hm(23, 55), weekdayOnly: true, untilDone: true },
  { job: 'monthly', from: hm(18, 35), to: hm(23, 30), weekdayOnly: true, untilDone: true },
  { job: 'futures', from: 0, to: 0, weekdayOnly: false, untilDone: false, at: [hm(6, 10), hm(8, 10), hm(15, 20), hm(17, 20), hm(19, 20), hm(21, 20), hm(23, 20)] },
  { job: 'commodities', from: 0, to: 0, weekdayOnly: false, untilDone: false, at: [hm(6, 10), hm(8, 10), hm(15, 20)] },
  { job: 'earnings', from: 0, to: 0, weekdayOnly: false, untilDone: false, at: [hm(8, 10)] },
  { job: 'treasury', from: 0, to: 0, weekdayOnly: false, untilDone: false, at: [hm(6, 10), hm(8, 10), hm(15, 20)] },
  { job: 'macro', from: 0, to: 0, weekdayOnly: false, untilDone: false, at: [hm(6, 10), hm(8, 10), hm(15, 20), hm(17, 20), hm(19, 20), hm(21, 20), hm(23, 20)] },
  { job: 'us-index', from: 0, to: 0, weekdayOnly: false, untilDone: false, at: [hm(7, 10), hm(8, 10)] },
];
const RETRY_MS = 20 * 60_000;

const log = (...a: unknown[]) => console.log(new Date().toLocaleTimeString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false }), ...a);

function runJob(job: string): Promise<{ ok: boolean; out: string }> {
  return new Promise((resolve) => {
    const child = spawn(`npx tsx --env-file=../../.env src/run-job.ts ${job}`, { shell: true, cwd: process.cwd(), windowsHide: true });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    const timer = setTimeout(() => child.kill(), 20 * 60_000);
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ ok: code === 0, out });
    });
    child.on('error', () => resolve({ ok: false, out: '無法啟動' }));
  });
}

const doneOn = new Map<string, string>(); // job → 已完成的日期
const lastTry = new Map<string, number>(); // job → 上次嘗試時間
const firedAt = new Map<string, string>(); // job:時間點 → 已執行的日期

async function tick() {
  const p = taipeiParts();
  const weekend = isWeekend(p);
  for (const r of RULES) {
    if (r.weekdayOnly && weekend) continue;
    if (r.untilDone) {
      if (doneOn.get(r.job) === p.date) continue;
      if (p.minutesOfDay < r.from || p.minutesOfDay >= r.to) continue;
      if (Date.now() - (lastTry.get(r.job) ?? 0) < RETRY_MS) continue;
      lastTry.set(r.job, Date.now());
      const { ok, out } = await runJob(r.job);
      // 成功:程式印出「✅ 完成」、「今天已經成功做過」或「不是交易日」;來源還沒公布時會印「來源還沒公布」,稍後再試
      const done = ok && /✅ 完成|今天已經成功做過|不是交易日|每月 \d+ 日以後不需要/.test(out);
      if (done) doneOn.set(r.job, p.date);
      log(`${r.job}:${done ? '完成' : ok ? '來源尚未公布,稍後再試' : `失敗 ${out.trim().split('\n').slice(-1)[0]?.slice(0, 120) ?? ''}`}`);
    } else {
      for (const t of r.at ?? []) {
        const key = `${r.job}:${t}`;
        if (p.minutesOfDay < t || p.minutesOfDay >= t + 30 || firedAt.get(key) === p.date) continue;
        firedAt.set(key, p.date);
        const { ok, out } = await runJob(r.job);
        log(`${r.job}:${ok ? '已執行' : `失敗 ${out.trim().split('\n').slice(-1)[0]?.slice(0, 120) ?? ''}`}`);
      }
    }
  }
}

log('電腦版排程啟動(備援 GitHub 排程)');
for (;;) {
  try {
    await tick();
  } catch (e) {
    log('錯誤:', e instanceof Error ? e.message : e);
  }
  await new Promise((r) => setTimeout(r, 60_000));
}
