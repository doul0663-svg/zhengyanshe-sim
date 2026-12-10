import { FX_USDTWD, GOLD_FUT, OIL_SERIES, parseEiaSpotHtml, parseTreasuryCsv, parseYahooChart } from '@zys/shared';
import { db } from './db';

/**
 * 原油(期貨 Yahoo、現貨 EIA)與美國公債殖利率(財政部)每日更新。每個來源只在這個檔案接觸,之後要換來源只需改這裡。
 * 全部都是 upsert,重複執行不會出錯;每次只更新最近的資料,首次執行時多抓一些歷史。
 */
const UA = 'Mozilla/5.0 (compatible; zhengyanshe-edu/1.0)';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const KEEP_DAYS = 800;

async function getText(url: string): Promise<string> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(40_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (e) {
      lastErr = e;
      await sleep(2000 * 2 ** attempt);
    }
  }
  throw new Error(`抓取失敗 ${url}: ${lastErr instanceof Error ? lastErr.message : lastErr}`);
}

async function upsert(table: string, rows: object[], onConflict: string) {
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await db.from(table).upsert(rows.slice(i, i + 500), { onConflict });
    if (error) throw new Error(`${table} 寫入失敗: ${error.message}`);
  }
}

/** 美東現在的日期與分鐘數 */
function newYork(now: Date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(now).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

/** 原油期貨(Yahoo)與現貨(EIA)。期貨「今天」那根在美東 17:05 前還是盤中暫時價格,丟掉。 */
export async function runCommoditiesUpdate(now = new Date()): Promise<{ futures: number; spot: number }> {
  let futures = 0;
  let spot = 0;
  const ny = newYork(now);
  // 美元兌新台幣、黃金期貨也走同一個 Yahoo 介面(同一張表,symbol = usdtwd / gold_fut)
  for (const s of [...OIL_SERIES.filter((x) => x.kind === 'futures'), { key: FX_USDTWD.key, symbol: FX_USDTWD.symbol }, { key: GOLD_FUT.key, symbol: GOLD_FUT.symbol }]) {
    const json = JSON.parse(await getText(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s.symbol)}?range=1y&interval=1d`));
    const bars = parseYahooChart(json).filter((b) => !(b.date === ny.date && ny.minutes < 17 * 60 + 5));
    if (!bars.length) throw new Error(`${s.symbol} 沒有解析出任何資料(來源格式可能改了)`);
    await upsert('commodity_daily', bars.map((b) => ({ symbol: s.key, date: b.date, open: b.open, high: b.high, low: b.low, close: b.close })), 'symbol,date');
    futures += bars.length;
    await sleep(1500);
  }
  const cutoff = new Date(now.getTime() - KEEP_DAYS * 86_400_000).toISOString().slice(0, 10);
  for (const s of OIL_SERIES.filter((x) => x.kind === 'spot')) {
    const rows = parseEiaSpotHtml(await getText(`https://www.eia.gov/dnav/pet/hist/LeafHandler.ashx?n=pet&s=${s.symbol.toLowerCase()}&f=d`)).filter((r) => r.date >= cutoff);
    if (rows.length < 100) throw new Error(`${s.symbol} 現貨只解析出 ${rows.length} 筆(來源格式可能改了)`);
    await upsert('commodity_daily', rows.map((r) => ({ symbol: s.key, date: r.date, close: r.close })), 'symbol,date');
    spot += rows.length;
    await sleep(1500);
  }
  return { futures, spot };
}

/** 美國財政部每日殖利率曲線。表裡日期不足 300 天時一併抓前一年回補。 */
export async function runTreasuryUpdate(now = new Date()): Promise<{ rows: number; latest: string | null }> {
  const year = now.getUTCFullYear();
  const { count } = await db.from('treasury_yields').select('date', { count: 'exact', head: true }).eq('tenor', '10y');
  const years = (count ?? 0) < 300 ? [year - 1, year] : [year];
  let rows = 0;
  let latest: string | null = null;
  for (const y of years) {
    const csv = await getText(`https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${y}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${y}&page&_format=csv`);
    const parsed = parseTreasuryCsv(csv);
    if (!parsed.length) throw new Error(`財政部 ${y} 年殖利率沒有解析出任何資料(來源格式可能改了)`);
    await upsert('treasury_yields', parsed.map((r) => ({ date: r.date, tenor: r.tenor, yield: r.yield })), 'date,tenor');
    rows += parsed.length;
    for (const r of parsed) if (!latest || r.date > latest) latest = r.date;
    await sleep(1500);
  }
  return { rows, latest };
}
