import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseMiIndexDay, taipeiParts } from '@zys/shared';
import { fetchInstitutional, fetchMarginDay } from './chips-data';
import { fetchValuationDay } from './fundamentals-data';
import { fetchJson } from './http';
import { fetchTpexDay, fetchTpexInstitutional, fetchTpexMargin, fetchTpexValuation } from './tpex-data';

/**
 * 實測「官方資料幾點出來」:每 2 分鐘輕量探測各來源,記下第一次看到「指定日期的資料」的時間。
 * 探測只讀回應開頭約 400 位元組就中斷連線(流量幾乎為零);看起來出現了才完整下載一次、用解析器確認資料筆數,之後就不再探測該來源。
 * 用法:npm run probe-publish -w @zys/worker -- 2026-10-20 2026-10-21   (可給多個日期,依序進行;每個日期從 13:20 開始,到 23:30 或全部出現為止)
 * 結果:apps/worker/.progress/publish-times.md
 */
const dates = process.argv.slice(2).filter((a) => /^\d{4}-\d{2}-\d{2}$/.test(a));
if (dates.length === 0) dates.push(taipeiParts().date);
const OUT = join(process.cwd(), '.progress');
mkdirSync(OUT, { recursive: true });
const file = join(OUT, 'publish-times.md');
const POLL_MS = 120_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const clock = () => new Date().toLocaleTimeString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false });
const nowMin = () => {
  const p = taipeiParts();
  return { date: p.date, min: p.minutesOfDay };
};
const log = (s: string) => {
  console.log(`${clock()} ${s}`);
  appendFileSync(file, `${s}\n`);
};

/** 只讀回應開頭 bytes 位元組 */
async function peek(url: string, init?: RequestInit, bytes = 400): Promise<string> {
  const res = await fetch(url, { ...init, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; zys-probe/1.0)', ...(init?.headers ?? {}) }, signal: AbortSignal.timeout(20_000) });
  if (!res.body) return '';
  const reader = res.body.getReader();
  let text = '';
  const dec = new TextDecoder();
  while (text.length < bytes) {
    const { value, done } = await reader.read();
    if (done) break;
    text += dec.decode(value, { stream: true });
  }
  await reader.cancel().catch(() => {});
  return text;
}

interface Source {
  key: string;
  label: string;
  /** 便宜的初步判斷;回傳 true 才做完整確認 */
  maybe: (d: string) => Promise<boolean>;
  /** 完整確認(筆數夠才算出現) */
  verify: (d: string) => Promise<boolean>;
}

const c = (d: string) => d.replaceAll('-', '');
const roc = (d: string) => `${Number(d.slice(0, 4)) - 1911}${d.slice(5, 7)}${d.slice(8, 10)}`;
const rocSlash = (d: string) => `${Number(d.slice(0, 4)) - 1911}/${d.slice(5, 7)}/${d.slice(8, 10)}`;
const TAIFEX = 'https://openapi.taifex.com.tw/v1';

const SOURCES: Source[] = [
  {
    key: 'twse_close',
    label: '證交所 個股收盤行情(MI_INDEX)',
    maybe: async (d) => (await peek(`https://www.twse.com.tw/rwd/zh/afterTrading/MI_INDEX?date=${c(d)}&type=ALLBUT0999&response=json`)).includes('"tables"'),
    verify: async (d) => {
      const r = parseMiIndexDay(await fetchJson(`https://www.twse.com.tw/rwd/zh/afterTrading/MI_INDEX?date=${c(d)}&type=ALLBUT0999&response=json`));
      return r.date === d && r.rows.length > 500;
    },
  },
  {
    key: 'twse_openapi_day_all',
    label: '證交所 openapi STOCK_DAY_ALL(我們原本用的舊介面)',
    maybe: async (d) => (await peek('https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL', undefined, 200)).includes(`"Date":"${roc(d)}"`),
    verify: async () => true,
  },
  {
    key: 'tpex_close',
    label: '櫃買 上櫃收盤行情',
    maybe: async (d) => (await peek(`https://www.tpex.org.tw/www/zh-tw/afterTrading/otc?date=${encodeURIComponent(d.replaceAll('-', '/'))}&type=EW&response=json`)).includes(rocSlash(d)),
    verify: async (d) => (await fetchTpexDay(d)).length > 300,
  },
  {
    key: 'twse_t86',
    label: '證交所 三大法人買賣超(T86)',
    maybe: async (d) => (await peek(`https://www.twse.com.tw/rwd/zh/fund/T86?date=${c(d)}&selectType=ALLBUT0999&response=json`, undefined, 120)).includes('"stat":"OK"'),
    verify: async (d) => ((await fetchInstitutional(d))?.size ?? 0) > 500,
  },
  {
    key: 'tpex_inst',
    label: '櫃買 三大法人買賣超',
    maybe: async (d) => (await peek(`https://www.tpex.org.tw/web/stock/3insti/daily_trade/3itrade_hedge_result.php?l=zh-tw&o=json&se=EW&t=D&d=${rocSlash(d)}`)).includes(rocSlash(d)),
    verify: async (d) => ((await fetchTpexInstitutional(d))?.size ?? 0) > 300,
  },
  {
    key: 'twse_per',
    label: '證交所 本益比/殖利率/淨值比(BWIBBU_d)',
    maybe: async (d) => (await peek(`https://www.twse.com.tw/rwd/zh/afterTrading/BWIBBU_d?date=${c(d)}&selectType=ALL&response=json`, undefined, 120)).includes('"stat":"OK"'),
    verify: async (d) => ((await fetchValuationDay(d))?.size ?? 0) > 500,
  },
  {
    key: 'tpex_per',
    label: '櫃買 本益比/殖利率/淨值比',
    maybe: async (d) => (await peek(`https://www.tpex.org.tw/web/stock/aftertrading/peratio_analysis/pera_result.php?l=zh-tw&o=json&d=${rocSlash(d)}`)).includes(rocSlash(d)),
    verify: async (d) => ((await fetchTpexValuation(d))?.size ?? 0) > 300,
  },
  {
    key: 'twse_margin',
    label: '證交所 融資融券(MI_MARGN)',
    maybe: async (d) => (await peek(`https://www.twse.com.tw/rwd/zh/marginTrading/MI_MARGN?date=${c(d)}&selectType=ALL&response=json`, undefined, 120)).includes('"stat":"OK"'),
    verify: async (d) => ((await fetchMarginDay(d))?.size ?? 0) > 500,
  },
  {
    key: 'tpex_margin',
    label: '櫃買 融資融券',
    maybe: async (d) => (await peek(`https://www.tpex.org.tw/web/stock/margin_trading/margin_balance/margin_bal_result.php?l=zh-tw&o=json&d=${rocSlash(d)}`)).includes(rocSlash(d)),
    verify: async (d) => ((await fetchTpexMargin(d))?.size ?? 0) > 300,
  },
  {
    key: 'taifex_openapi_fut',
    label: '期交所 openapi 台指期日行情',
    maybe: async (d) => (await peek(`${TAIFEX}/DailyMarketReportFut`, undefined, 120)).includes(`"Date":"${c(d)}"`),
    verify: async () => true,
  },
  {
    key: 'taifex_openapi_inst',
    label: '期交所 openapi 三大法人期貨',
    maybe: async (d) => (await peek(`${TAIFEX}/MarketDataOfMajorInstitutionalTradersDetailsOfFuturesContractsBytheDate`, undefined, 120)).includes(`"Date":"${c(d)}"`),
    verify: async () => true,
  },
  {
    key: 'taifex_download_fut',
    label: '期交所 下載介面 台指期(我們新加的來源)',
    maybe: async (d) => {
      const slash = d.replaceAll('-', '/');
      const res = await fetch('https://www.taifex.com.tw/cht/3/futDataDown', {
        method: 'POST',
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; zys-probe/1.0)', 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ down_type: '1', commodity_id: 'TX', commodity_id2: '', queryStartDate: slash, queryEndDate: slash }),
        signal: AbortSignal.timeout(20_000),
      });
      const text = new TextDecoder('big5').decode(await res.arrayBuffer());
      return !text.trimStart().startsWith('<') && text.includes(slash);
    },
    verify: async () => true,
  },
];

async function runDate(d: string) {
  log(`\n## ${d}(${['日', '一', '二', '三', '四', '五', '六'][new Date(`${d}T00:00:00Z`).getUTCDay()]})`);
  const found = new Map<string, string>();
  let first = true; // 第一輪就已經存在的,只能知道「探測開始前就有了」,實際時間更早
  for (;;) {
    const n = nowMin();
    if (n.date > d || (n.date === d && n.min >= 23 * 60 + 30)) break;
    if (n.date < d || n.min < 13 * 60 + 20) {
      await sleep(60_000);
      continue;
    }
    for (const s of SOURCES) {
      if (found.has(s.key)) continue;
      try {
        if ((await s.maybe(d)) && (await s.verify(d))) {
          found.set(s.key, clock());
          log(`- ${first ? '≤ ' : ''}${clock()}  ${s.label}${first ? '(探測開始前就已經有了,實際更早)' : ''}`);
        }
      } catch {
        /* 暫時連不上就下一輪再試 */
      }
      await sleep(1500);
    }
    first = false;
    if (found.size === SOURCES.length) break;
    await sleep(POLL_MS);
  }
  const missing = SOURCES.filter((s) => !found.has(s.key)).map((s) => s.label);
  if (missing.length) log(`- (到 23:30 仍未出現:${missing.join('、')})`);
}

writeFileSync(file, `# 官方資料出現時間實測(台北時間;每 2 分鐘探測一次,所以實際時間最多比表上早 2 分鐘)\n`);
for (const d of dates) await runDate(d);
log('\n探測結束');
