import { US_INDICES, dropUnfinishedBar, parseYahooChart } from '@zys/shared';
import { db } from './db';

/**
 * 美股指數每日收盤(S&P 500、費城半導體、那斯達克綜合、羅素 2000)。
 * 來源:Yahoo Finance 圖表介面(非官方、沒有授權條款,僅供教學參考)。這個檔案是唯一接觸該來源的地方,
 * 之後要換成有授權的來源,只需要改 fetchYahoo。每個指數每天只抓一次,指數之間保持間隔。
 */
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const UA = 'Mozilla/5.0 (compatible; zhengyanshe-edu/1.0)';

async function fetchYahoo(symbol: string, range: string): Promise<unknown> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=1d`;
  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      lastErr = e;
      await sleep(2000 * 2 ** attempt);
    }
  }
  throw new Error(`抓取 ${symbol} 失敗: ${lastErr instanceof Error ? lastErr.message : lastErr}`);
}

/** 更新四個指數。range:'10d'(每日更新)或 '1y'/'2y'(回補)。回傳寫入筆數與各指數最新日期。 */
export async function runUsIndexUpdate(range = '10d', now = new Date()): Promise<{ count: number; latest: Record<string, string | null> }> {
  let count = 0;
  const latest: Record<string, string | null> = {};
  for (const idx of US_INDICES) {
    const bars = dropUnfinishedBar(parseYahooChart(await fetchYahoo(idx.symbol, range)), now);
    if (!bars.length) throw new Error(`${idx.symbol} 沒有解析出任何資料(來源格式可能改了)`);
    const rows = bars.map((b) => ({ symbol: idx.key, date: b.date, open: b.open, high: b.high, low: b.low, close: b.close }));
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await db.from('us_index_daily').upsert(rows.slice(i, i + 500), { onConflict: 'symbol,date' });
      if (error) throw new Error(`us_index_daily 寫入失敗: ${error.message}`);
    }
    count += rows.length;
    latest[idx.key] = bars[bars.length - 1]!.date;
    await sleep(1500);
  }
  return { count, latest };
}
