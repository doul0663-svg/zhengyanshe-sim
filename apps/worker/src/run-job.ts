import { afterCloseDate, isRealFinal, recordCoversDate, tagJobMessage, taipeiParts } from '@zys/shared';
import { runChipsUpdate } from './chips-daily';
import { runDailyUpdate } from './daily';
import { db, logJob } from './db';
import { runCommoditiesUpdate, runTreasuryUpdate } from './commodities-treasury';
import { runCompanyBasicSync } from './company-basic';
import { runEarningsCalendar } from './earnings-calendar';
import { runDayTradeSblUpdate } from './daytrade-sbl';
import { runDividendsUpdate } from './dividends';
import { runMarketMarginUpdate } from './market-margin';
import { runNewListings } from './new-listings';
import { runHoldersDrip } from './holders-drip';
import { runTdccUpdate } from './tdcc';
import { runMarketFlowsUpdate } from './market-flows';
import { runExtendedCompute } from './extended';
import { runMonthlyUpdate, runValuationUpdate } from './fundamentals-daily';
import { runHeatmapUpdate } from './heatmap-daily';
import { runIndexUpdate } from './index-daily';
import { runFomcRates, runFuturesUpdate, runMacroActuals, runMacroSeries, seedMacroEvents } from './market-overview';
import { runUsIndexUpdate } from './us-index';
import { detectClosure, ensureCalendar } from './trading-calendar';

/**
 * 單次執行一項「收盤後」工作(給 GitHub Actions 排程用,電腦不用開機)。
 * 用法:tsx src/run-job.ts <工作名稱>
 *   環境變數 FORCE=1:忽略「今天已經做過」直接執行(測試資料來源能不能連線用)。
 *   環境變數 FINAL=1:這是當天最後一次機會,來源還沒公布就視為失敗(讓 GitHub 寄出失敗通知)。
 *
 * 每項工作的行為:
 * - 不是交易日(週末或休市)就跳過(期貨、總經、美股指數不看交易日)。
 * - 今天已經成功做過(job_runs 有今天的成功紀錄,不論是本機 worker 還是 Actions 做的)就跳過,不重複抓資料。
 * - 來源還沒公布就正常結束,等下一個排程時段再試;所有寫入都是 upsert,重複執行不會出錯。
 * 這些工作全部由程式依規則計算,沒有使用任何 AI。
 */

interface Outcome {
  ready: boolean;
  message: string;
}
interface Job {
  /** 寫進 job_runs 的名稱(和本機 worker 相同,兩邊會互相知道「今天已經做過」) */
  log: string;
  tradingDayOnly: boolean;
  /** 「今天已做過」的判斷:成功紀錄的 message 必須包含這段文字(例如熱力圖要「法人已含」才算完成) */
  doneNeedle?: string;
  /** 來源還沒完整時,先把已有的部分存起來並留下紀錄(只有熱力圖:先存價量,法人買賣超之後補上);其他工作「還沒公布」絕不能寫成成功 */
  partial?: boolean;
  /** 每次都要執行,不看「今天已做過」(例如期貨、總經實際值) */
  always?: boolean;
  /** 只在每月幾日(含)以前執行 */
  maxDayOfMonth?: number;
  run: (date: string) => Promise<Outcome>;
}

const JOBS: Record<string, Job> = {
  daily: {
    log: 'daily_bars',
    tradingDayOnly: true,
    run: async (d) => {
      const r = await runDailyUpdate(d);
      return { ready: r.ready, message: `${r.updated} 檔` };
    },
  },
  index: {
    log: 'index_daily',
    tradingDayOnly: true,
    run: async (d) => {
      const r = await runIndexUpdate(d);
      return { ready: r.ready, message: `${r.count} 筆` };
    },
  },
  heatmap: {
    log: 'market_heatmap',
    tradingDayOnly: true,
    partial: true,
    doneNeedle: '法人已含',
    run: async (d) => {
      const r = await runHeatmapUpdate(d);
      return { ready: r.ready && r.inst, message: `${r.count} 檔,法人${r.inst ? '已含' : '待補'}` };
    },
  },
  'chips-institutional': {
    log: 'chips_institutional',
    tradingDayOnly: true,
    run: async (d) => {
      const r = await runChipsUpdate('institutional', d);
      return { ready: r.ready, message: `${r.updated} 檔` };
    },
  },
  'chips-margin': {
    log: 'chips_margin',
    tradingDayOnly: true,
    run: async (d) => {
      const r = await runChipsUpdate('margin', d);
      return { ready: r.ready, message: `${r.updated} 檔` };
    },
  },
  valuation: {
    log: 'valuation_daily',
    tradingDayOnly: true,
    run: async (d) => {
      const r = await runValuationUpdate(d);
      return { ready: r.ready, message: `${r.updated} 檔` };
    },
  },
  monthly: {
    log: 'monthly_fundamentals',
    tradingDayOnly: true,
    maxDayOfMonth: 15,
    run: async () => {
      const r = await runMonthlyUpdate();
      return { ready: true, message: `營收 ${r.revenue}、EPS ${r.eps}` };
    },
  },
  extended: {
    log: 'extended_compute',
    tradingDayOnly: true,
    run: async (d) => {
      const r = await runExtendedCompute(d);
      return { ready: r.ready, message: `${r.computed} 檔` };
    },
  },
  'clear-live': {
    log: 'clear_live',
    tradingDayOnly: true,
    always: true,
    run: async (d) => {
      // 盤中即時資料(報價、誰在看哪檔)只保留到「下一個交易日早上 6 點」;之後全部清空,畫面只剩正式的歷史資料
      const cutoff = `${d}T06:00:00+08:00`;
      // 清掉之前先記下「最後一次即時報價」的時間,讓系統狀態頁隔天還看得到
      const newest = await db.from('quotes_live').select('updated_at').order('updated_at', { ascending: false }).limit(1);
      const newestAt = newest.data?.[0]?.updated_at as string | undefined;
      if (newestAt) await logJob('last_quote', 'success', newestAt);
      const q = await db.from('quotes_live').delete({ count: 'exact' }).lt('updated_at', cutoff);
      if (q.error) throw new Error(`清除即時報價失敗: ${q.error.message}`);
      const w = await db.from('watch_heartbeats').delete({ count: 'exact' }).lt('last_seen', cutoff);
      if (w.error) throw new Error(`清除觀看紀錄失敗: ${w.error.message}`);
      return { ready: true, message: `報價 ${q.count ?? 0}、觀看 ${w.count ?? 0}` };
    },
  },
  earnings: {
    log: 'earnings_calendar',
    tradingDayOnly: false,
    always: true,
    run: async () => {
      const r = await runEarningsCalendar();
      return { ready: true, message: `${r.events} 筆` };
    },
  },
  dividends: {
    log: 'dividends',
    tradingDayOnly: true,
    run: async () => {
      const r = await runDividendsUpdate();
      const ok = r.dividends > 0 || r.notices > 0;
      return { ready: ok, message: `股利 ${r.dividends} 筆、除權息預告 ${r.notices} 筆${r.errors.length ? `(部分失敗:${r.errors.join(';').slice(0, 120)})` : ''}` };
    },
  },
  'market-margin': {
    log: 'market_margin',
    tradingDayOnly: true,
    run: async (d) => {
      const r = await runMarketMarginUpdate(d);
      return { ready: r.ready, message: r.ready ? '1 天' : '0 天' };
    },
  },
  'daytrade-sbl': {
    log: 'daytrade_sbl',
    tradingDayOnly: true,
    run: async (d) => {
      const r = await runDayTradeSblUpdate(d);
      return { ready: r.ready, message: `當沖 ${r.dt}、借券 ${r.sbl} 檔` };
    },
  },
  'holders-history': {
    log: 'holders_history',
    tradingDayOnly: false,
    always: true,
    run: async () => {
      const r = await runHoldersDrip();
      return { ready: true, message: `補 ${r.done} 筆,還剩 ${r.remaining} 檔` };
    },
  },
  tdcc: {
    log: 'tdcc_holders',
    tradingDayOnly: false,
    always: true,
    run: async () => {
      const r = await runTdccUpdate();
      return { ready: r.ready, message: `${r.rows} 檔(資料日 ${r.date ?? '—'})` };
    },
  },
  'market-flows': {
    log: 'market_flows',
    tradingDayOnly: true,
    run: async (d) => {
      const r = await runMarketFlowsUpdate(d);
      return { ready: r.ready, message: `${r.rows} 列` };
    },
  },
  commodities: {
    log: 'commodities_daily',
    tradingDayOnly: false,
    always: true,
    run: async () => {
      const r = await runCommoditiesUpdate();
      return { ready: true, message: `期貨 ${r.futures}、現貨 ${r.spot} 筆` };
    },
  },
  treasury: {
    log: 'treasury_daily',
    tradingDayOnly: false,
    always: true,
    run: async () => {
      const r = await runTreasuryUpdate();
      return { ready: true, message: `${r.rows} 筆,最新 ${r.latest ?? '—'}` };
    },
  },
  'new-listings': {
    log: 'new_listings',
    tradingDayOnly: false,
    always: true,
    run: async () => {
      const r = await runNewListings();
      if (r.failed.length > 0) throw new Error(`新增失敗：${r.failed.join('、')}${r.added.length ? `（已新增 ${r.added.join('、')}）` : ''}`);
      return { ready: true, message: r.added.length ? `新增 ${r.added.join('、')}` : '沒有新上市上櫃公司' };
    },
  },
  'company-basic': {
    log: 'company_basic',
    tradingDayOnly: false,
    always: true,
    run: async () => {
      const r = await runCompanyBasicSync();
      return { ready: true, message: `上市 ${r.twse}、上櫃 ${r.tpex} 家` };
    },
  },
  futures: {
    log: 'futures_daily',
    tradingDayOnly: false,
    always: true,
    run: async () => {
      const r = await runFuturesUpdate();
      return { ready: true, message: `台指期 ${r.bars}、PCR ${r.pcr}、法人 ${r.inst}` };
    },
  },
  macro: {
    log: 'macro_actuals',
    tradingDayOnly: false,
    always: true,
    run: async (d) => {
      await seedMacroEvents();
      const n = (await runMacroActuals(new Date(), d)) + (await runFomcRates(new Date(), d));
      const s = await runMacroSeries(d);
      return { ready: true, message: `實際值/前值 ${n} 筆${s ? `、歷史序列 ${s} 筆` : ''}` };
    },
  },
  'us-index': {
    log: 'us_index_daily',
    tradingDayOnly: false,
    run: async () => {
      const r = await runUsIndexUpdate();
      return { ready: true, message: `${r.count} 筆` };
    },
  },
};

async function isTradingDay(date: string): Promise<boolean> {
  await ensureCalendar();
  const { data } = await db.from('trading_calendar').select('is_open').eq('date', date).maybeSingle();
  if (data) return Boolean(data.is_open);
  const wd = new Date(`${date}T00:00:00Z`).getUTCDay(); // 以「要處理的那一天」判斷是不是週末,不是以現在
  return wd !== 0 && wd !== 6;
}

async function alreadyDone(job: Job, date: string): Promise<boolean> {
  const { data, error } = await db.from('job_runs').select('message, finished_at').eq('job', job.log).eq('status', 'success').gte('finished_at', `${date}T00:00:00+08:00`).limit(50);
  if (error) throw new Error(`讀取工作紀錄失敗: ${error.message}`);
  return (data ?? []).some((x) => recordCoversDate({ message: x.message as string | null, finishedAt: String(x.finished_at) }, date, job.doneNeedle));
}

async function main(): Promise<number> {
  const name = process.argv[2] ?? '';
  const job = JOBS[name];
  if (!job) {
    console.error(`未知的工作「${name}」。可用:${Object.keys(JOBS).join('、')}`);
    return 2;
  }
  const p = taipeiParts();
  // GitHub 的排程常常延遲數小時:收盤後的工作如果拖到隔天凌晨(台北 06:00 前)才執行,處理的應該是「前一天」的資料,
  // 不能把隔天當成今天(否則會抓錯日期、前一天的資料永遠漏掉)。期貨、總經、美股指數不看日期,不受影響。
  const date = job.tradingDayOnly ? afterCloseDate(p) : p.date;
  const final = process.env.FINAL === '1' && (!job.tradingDayOnly || isRealFinal(date, p));
  process.env.FINAL = final ? '1' : '0'; // 個別工作也會讀這個值
  console.log(`[${name}] 處理日期 ${date},台北時間 ${p.date} ${String(Math.floor(p.minutesOfDay / 60)).padStart(2, '0')}:${String(p.minutesOfDay % 60).padStart(2, '0')}${final ? '(今天最後一次機會)' : ''}`);

  if (job.tradingDayOnly && !(await isTradingDay(date))) {
    console.log('今天不是交易日,跳過。');
    return 0;
  }
  // 財報旺季(3、5、8、11 月)申報期限常順延到 15 日以後(例如 11/14 是週六 → 11/16),整個月都要檢查
  const dayLimit = [3, 5, 8, 11].includes(Number(date.slice(5, 7))) ? 31 : job.maxDayOfMonth;
  if (dayLimit && Number(date.slice(8, 10)) > dayLimit) {
    console.log(`每月 ${dayLimit} 日以後不需要執行,跳過。`);
    return 0;
  }
  if (!job.always && process.env.FORCE !== '1' && (await alreadyDone(job, date))) {
    console.log('今天已經成功做過了,跳過。');
    return 0;
  }

  try {
    const r = await job.run(date);
    if (r.ready) {
      await logJob(job.log, 'success', tagJobMessage(date, r.message));
      console.log(`✅ 完成:${r.message}`);
      return 0;
    }
    if (job.partial && r.message && !r.message.startsWith('0 ')) await logJob(job.log, 'success', tagJobMessage(date, r.message)); // 部分完成(例如熱力圖先存價量),留下紀錄
    if (final) {
      // 颱風假等臨時休市:官方資料確認當天沒有交易 → 記為休市,不算失敗
      if (job.tradingDayOnly && (await detectClosure(date))) {
        await logJob(job.log, 'success', tagJobMessage(date, '當天休市(無交易),略過'));
        console.log(`📴 ${date} 休市,略過`);
        return 0;
      }
      const msg = `今天最後一次嘗試仍然沒有取得資料(${r.message})`;
      await logJob(job.log, 'failed', tagJobMessage(date, msg));
      console.error(`❌ ${msg}`);
      return 1;
    }
    console.log(`來源還沒公布,等下一個時段再試(${r.message})`);
    return 0;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await logJob(job.log, 'failed', msg);
    console.error(`❌ 失敗:${msg}`);
    return 1;
  }
}

process.exit(await main());
