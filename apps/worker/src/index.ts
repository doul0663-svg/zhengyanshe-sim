import { createServer } from 'node:http';
import { inAutoRunWindow, isAfterClose, isMarketHours, isWeekend, taipeiParts, type TaipeiParts } from '@zys/shared';
import { db, logJob } from './db';
import { env } from './env';
import { runChipsUpdate } from './chips-daily';
import { runFomcRates, runFuturesUpdate, runMacroActuals, runMacroSeries, seedMacroEvents } from './market-overview';
import { runDailyUpdate } from './daily';
import { runHeatmapUpdate } from './heatmap-daily';
import { runIndexUpdate } from './index-daily';
import { runUsIndexUpdate } from './us-index';
import { runMonthlyUpdate, runValuationUpdate } from './fundamentals-daily';
import { expirePendingOrders, matchPendingOrders } from './matcher';
import { activeTargets, finalTargets, pollQuotes } from './quotes';
import { writeEquitySnapshots } from './snapshots';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/**
 * QUOTES_ONLY=1:只做盤中報價、撮合、收盤失效委託與資產快照。收盤後的資料更新(日 K、法人、熱力圖、期貨、總經…)
 * 交給 GitHub Actions 排程,放在雲端主機時建議開啟,避免兩邊重複對證交所發請求。
 */
const quotesOnly = process.env.QUOTES_ONLY === '1';
/**
 * AUTO_EXIT=1(手機用):不在「平日 08:00–13:45」就自己結束(結束代碼 0,啟動腳本看到 0 就不會重新啟動),
 * 讓手機在盤後、假日或忘記關掉時不會一直在背景耗電。
 */
const autoExit = process.env.AUTO_EXIT === '1';
const SNAPSHOT_MIN = 13 * 60 + 35; // 13:35
const HELD_REFRESH_MS = 60_000;
/** 每分鐘在日誌留一行「還活著」的紀錄(手機的狀態指令會顯示),不會每 5 秒洗版 */
const LIVE_LOG_MS = 60_000;
let lastLiveLog = 0;
const clock = () => new Date().toLocaleTimeString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false });
const DAILY_MIN = 14 * 60; // 14:00(官方日成交資料約 14:00–14:30 公布,沒公布就每 10 分鐘重試)
const DAILY_GIVE_UP_MIN = 19 * 60;
const DAILY_RETRY_MS = 10 * 60_000;
// 籌碼:三大法人 17:00 起抓(官方約 16:00 後公布)、融資融券約 21:30 後公布;沒公布就每 30 分鐘重試
const INST_MIN = 17 * 60;
const INST_GIVE_UP_MIN = 19 * 60 + 30;
const MARGIN_MIN = 21 * 60 + 30;
const MARGIN_GIVE_UP_MIN = 23 * 60;
const CHIPS_RETRY_MS = 30 * 60_000;
// 估值(本益比等)約 17:30 後公布;月營收每月 1–15 日 18:00 檢查
const VAL_MIN = 17 * 60 + 30;
const VAL_GIVE_UP_MIN = 21 * 60;
const MONTHLY_MIN = 18 * 60;
// 熱力圖:14:10 先存價量,法人買賣超 17:00 後才有,之後每 30 分鐘重試到法人資料齊全,最晚 19:30
const HEAT_MIN = 14 * 60 + 10;
const HEAT_GIVE_UP_MIN = 19 * 60 + 30;

const tradingDayCache = new Map<string, boolean>();
async function isTradingDay(p: TaipeiParts): Promise<boolean> {
  const cached = tradingDayCache.get(p.date);
  if (cached !== undefined) return cached;
  const { data } = await db.from('trading_calendar').select('is_open').eq('date', p.date).maybeSingle();
  const open = data ? data.is_open : !isWeekend(p);
  tradingDayCache.set(p.date, open);
  return open;
}

let expiredOn = '';
let dailyOn = '';
let valuationOn = '';
let heatOn = '';
let indexOn = '';
let lastIndexTry = 0;
let lastHeatTry = 0;
let lastValuationTry = 0;
let monthlyOn = '';
const chipsOn = { institutional: '', margin: '' };
const lastChipsTry = { institutional: 0, margin: 0 };
let lastDailyTry = 0;
let snapshotOn = '';
let finalQuotesOn = '';
let lastFinalTry = 0;
let lastHeldRefresh = 0;
let failing = false;
let lastTickAt = Date.now();
let lastOkAt = Date.now();

/**
 * 市場總覽(期貨籌碼、美國總經):和股市是否開盤無關(夜盤跨日、美國數據在台灣深夜或假日公布),所以獨立於交易日判斷之外。
 * 期交所資料 15:00–20:00 與 05:30–09:00 每 30 分鐘檢查一次(日盤、夜盤資料公布的時段),其他時間每 3 小時一次;失敗不影響報價與撮合。
 */
const MARKET_BUSY_MS = 30 * 60_000;
const MARKET_IDLE_MS = 3 * 60 * 60_000;
let lastFuturesTry = 0;
let lastMacroCheck = 0;
let macroSeeded = false;
let usIndexOn = '';
let lastUsIndexTry = 0;
async function marketOverviewTick() {
  const p = taipeiParts();
  const busy = (p.minutesOfDay >= 15 * 60 && p.minutesOfDay < 20 * 60) || (p.minutesOfDay >= 5 * 60 + 30 && p.minutesOfDay < 9 * 60);
  if (Date.now() - lastFuturesTry >= (busy ? MARKET_BUSY_MS : MARKET_IDLE_MS)) {
    lastFuturesTry = Date.now();
    try {
      const r = await runFuturesUpdate();
      console.log(`[期貨] 台指期 ${r.bars}、PCR ${r.pcr}、法人 ${r.inst} 筆`);
      await logJob('futures_daily', 'success', `台指期 ${r.bars}、PCR ${r.pcr}、法人 ${r.inst}`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error('[期貨] 更新失敗:', msg);
      await logJob('futures_daily', 'failed', msg);
    }
  }
  // 美股指數:台北時間 07:00–11:00(美股已收盤)每 30 分鐘檢查,當天成功一次就停;失敗不影響其他工作
  if (p.minutesOfDay >= 7 * 60 && p.minutesOfDay < 11 * 60 && usIndexOn !== p.date && Date.now() - lastUsIndexTry >= MARKET_BUSY_MS) {
    lastUsIndexTry = Date.now();
    try {
      const r = await runUsIndexUpdate();
      usIndexOn = p.date;
      console.log(`[美股] 指數已更新 ${r.count} 筆`);
      await logJob('us_index_daily', 'success', `${r.count} 筆`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error('[美股] 更新失敗:', msg);
      await logJob('us_index_daily', 'failed', msg);
    }
  }
  // 每分鐘檢查一次是否有需要補實際值的總經事件(實際呼叫 BLS 的頻率由 runMacroActuals 限制)
  if (Date.now() - lastMacroCheck >= 60_000) {
    lastMacroCheck = Date.now();
    try {
      if (!macroSeeded) {
        await seedMacroEvents();
        macroSeeded = true;
      }
      const n = (await runMacroActuals(new Date(), p.date)) + (await runFomcRates(new Date(), p.date));
      const seriesRows = await runMacroSeries(p.date); // 每天只會真的執行一次
      if (seriesRows > 0) {
        console.log(`[總經] 歷史序列已更新 ${seriesRows} 筆`);
        await logJob('macro_series', 'success', `${seriesRows} 筆`);
      }
      if (n > 0) {
        console.log(`[總經] 更新 ${n} 筆實際值/前值`);
        await logJob('macro_actuals', 'success', `${n} 筆`);
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error('[總經] 更新失敗:', msg);
      await logJob('macro_actuals', 'failed', msg);
    }
  }
}

/** 收盤後(13:31 起)補抓一次最終報價,讓每檔(尤其沒人看的)都有收盤狀態的資料;失敗最多每 2 分鐘重試,到 13:44 為止 */
async function finalQuotesIfDue(p: TaipeiParts) {
  if (p.minutesOfDay < 13 * 60 + 31 || p.minutesOfDay >= 13 * 60 + 45 || finalQuotesOn === p.date || Date.now() - lastFinalTry < 120_000) return;
  lastFinalTry = Date.now();
  const targets = await finalTargets();
  const quotes = await pollQuotes(targets);
  finalQuotesOn = p.date;
  console.log(`[收盤] 已補抓最終報價 ${quotes.size} 檔`);
  await logJob('final_quotes', 'success', `${quotes.size} 檔`);
}

async function snapshotIfDue(p: TaipeiParts) {
  if (p.minutesOfDay >= SNAPSHOT_MIN && snapshotOn !== p.date) {
    // 先抓一次持股的最終報價再估值
    await pollQuotes(await activeTargets(true));
    const n = await writeEquitySnapshots(p.date);
    snapshotOn = p.date;
    console.log(`[收盤] 已寫入 ${n} 個帳戶的資產快照`);
    await logJob('equity_snapshots', 'success', `${n} 個帳戶`);
  }
}

async function tick() {
  if (!quotesOnly) await marketOverviewTick();
  const p = taipeiParts();
  if (!(await isTradingDay(p))) return;

  if (isMarketHours(p)) {
    const includeHeld = Date.now() - lastHeldRefresh >= HELD_REFRESH_MS;
    if (includeHeld) lastHeldRefresh = Date.now();
    const targets = await activeTargets(includeHeld);
    const quotes = await pollQuotes(targets);
    await matchPendingOrders(quotes, p.date);
    if (Date.now() - lastLiveLog >= LIVE_LOG_MS) {
      lastLiveLog = Date.now();
      console.log(`[報價] ${clock()} 正常,本輪抓 ${quotes.size} 檔(每 ${env.pollIntervalMs / 1000} 秒一輪)`);
    }
    return;
  }

  if (isAfterClose(p) && expiredOn !== p.date) {
    const n = await expirePendingOrders(p.date);
    expiredOn = p.date;
    console.log(`[收盤] ${n} 筆未成交委託已失效`);
    await logJob('expire_orders', 'success', `${n} 筆`);
  }

  if (quotesOnly) {
    await finalQuotesIfDue(p);
    await snapshotIfDue(p);
    return;
  }

  // 14:30 起更新當日日 K 與指標;來源尚未公布就每 10 分鐘重試,最晚到 19:00
  if (p.minutesOfDay >= DAILY_MIN && p.minutesOfDay < DAILY_GIVE_UP_MIN && dailyOn !== p.date) {
    if (Date.now() - lastDailyTry >= DAILY_RETRY_MS) {
      lastDailyTry = Date.now();
      const r = await runDailyUpdate(p.date);
      if (r.ready) {
        dailyOn = p.date;
        console.log(`[日K] 已更新 ${r.updated} 檔並重算指標`);
        await logJob('daily_bars', 'success', `${r.updated} 檔`);
      } else {
        console.log('[日K] 來源尚未公布今天的資料,稍後重試');
      }
    }
  }

  for (const [kind, from, until] of [
    ['institutional', INST_MIN, INST_GIVE_UP_MIN],
    ['margin', MARGIN_MIN, MARGIN_GIVE_UP_MIN],
  ] as const) {
    if (p.minutesOfDay >= from && p.minutesOfDay < until && chipsOn[kind] !== p.date && Date.now() - lastChipsTry[kind] >= CHIPS_RETRY_MS) {
      lastChipsTry[kind] = Date.now();
      const r = await runChipsUpdate(kind, p.date);
      const label = kind === 'institutional' ? '三大法人' : '融資融券';
      if (r.ready) {
        chipsOn[kind] = p.date;
        console.log(`[籌碼] ${label}已更新 ${r.updated} 檔`);
        await logJob(`chips_${kind}`, 'success', `${r.updated} 檔`);
      } else {
        console.log(`[籌碼] ${label}尚未公布,稍後重試`);
      }
    }
  }

  // 加權指數日資料(個股頁「疊加大盤」用):14:05 起檢查,來源還沒公布每 30 分鐘重試到 18:30
  if (p.minutesOfDay >= 14 * 60 + 5 && p.minutesOfDay < HEAT_GIVE_UP_MIN && indexOn !== p.date && Date.now() - lastIndexTry >= CHIPS_RETRY_MS) {
    lastIndexTry = Date.now();
    const r = await runIndexUpdate(p.date);
    if (r.ready) {
      indexOn = p.date;
      console.log(`[大盤] 加權指數已更新(${r.count} 筆)`);
      await logJob('index_daily', 'success', `${r.count} 筆`);
    } else {
      console.log('[大盤] 加權指數尚未公布今天的資料,稍後重試');
    }
  }

  if (p.minutesOfDay >= HEAT_MIN && p.minutesOfDay < HEAT_GIVE_UP_MIN && heatOn !== p.date && Date.now() - lastHeatTry >= CHIPS_RETRY_MS) {
    lastHeatTry = Date.now();
    const r = await runHeatmapUpdate(p.date);
    if (r.ready) {
      console.log(`[熱力圖] ${r.count} 檔,法人資料${r.inst ? '已包含' : '尚未公布,稍後補上'}`);
      await logJob('market_heatmap', 'success', `${r.count} 檔,法人${r.inst ? '已含' : '待補'}`);
      if (r.inst) heatOn = p.date;
    } else {
      console.log('[熱力圖] 來源尚未公布今天的資料,稍後重試');
    }
  }

  if (p.minutesOfDay >= VAL_MIN && p.minutesOfDay < VAL_GIVE_UP_MIN && valuationOn !== p.date && Date.now() - lastValuationTry >= CHIPS_RETRY_MS) {
    lastValuationTry = Date.now();
    const r = await runValuationUpdate(p.date);
    if (r.ready) {
      valuationOn = p.date;
      console.log(`[估值] 本益比等已更新 ${r.updated} 檔`);
      await logJob('valuation_daily', 'success', `${r.updated} 檔`);
    } else {
      console.log('[估值] 尚未公布,稍後重試');
    }
  }

  const dayOfMonth = Number(p.date.slice(8, 10));
  if (dayOfMonth <= 15 && p.minutesOfDay >= MONTHLY_MIN && monthlyOn !== p.date) {
    monthlyOn = p.date;
    const r = await runMonthlyUpdate();
    console.log(`[月更新] 營收 ${r.revenue} 筆、EPS ${r.eps} 檔`);
    await logJob('monthly_fundamentals', 'success', `營收 ${r.revenue}、EPS ${r.eps}`);
  }

  await finalQuotesIfDue(p);
  await snapshotIfDue(p);
}

async function main() {
  console.log(`Worker 啟動,報價間隔 ${env.pollIntervalMs}ms(台北時間 ${taipeiParts().date})${quotesOnly ? ';只跑即時報價與撮合(QUOTES_ONLY=1),收盤後資料由 GitHub Actions 更新' : ''}`);
  for (;;) {
    if (autoExit && !inAutoRunWindow(taipeiParts())) {
      console.log('[自動結束] 目前不是平日 08:00–13:45,Worker 結束。要在下一個交易日使用時再開啟即可。');
      process.exit(0);
    }
    const started = Date.now();
    lastTickAt = started;
    try {
      await tick();
      lastOkAt = Date.now();
      if (failing) {
        failing = false;
        console.log('[恢復] 報價更新已恢復正常');
        await logJob('quote_poll', 'success', '已恢復');
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error('[錯誤]', msg);
      if (!failing) {
        failing = true; // 只在「開始失敗」時寫一筆紀錄,避免洗版
        await logJob('quote_poll', 'failed', msg);
      }
    }
    await sleep(Math.max(0, env.pollIntervalMs - (Date.now() - started)));
  }
}

/**
 * 健康檢查:雲端主機會定期呼叫 GET /health。
 * 主迴圈超過 3 分鐘沒有跑完一輪(卡住或當掉)回 503,主機看到就會自動重啟;持續失敗則回報 degraded 但仍是 200
 * (資料來源暫時失敗不該造成無限重啟)。只有設定 PORT 時才會啟動。
 */
if (process.env.PORT) {
  createServer((req, res) => {
    if (req.url !== '/health') {
      res.writeHead(404).end();
      return;
    }
    const stuck = Date.now() - lastTickAt > 3 * 60_000;
    res.writeHead(stuck ? 503 : 200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: !stuck, degraded: failing, lastTickAt: new Date(lastTickAt).toISOString(), lastOkAt: new Date(lastOkAt).toISOString() }));
  }).listen(Number(process.env.PORT), () => console.log(`健康檢查端點已啟動(port ${process.env.PORT})`));
}

main();
