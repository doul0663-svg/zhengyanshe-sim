import { lastMonths, parseTpexStockDay, parseTwseStockDay, type Bar } from '@zys/shared';
import { computeAndStore, upsertBars } from './compute';
import { fetchJson } from './http';

const pad = (n: number) => String(n).padStart(2, '0');

/** 取得某檔某月的日 K(依市場使用對應來源)。 */
async function fetchMonth(code: string, market: 'tse' | 'otc', y: number, m: number): Promise<Bar[]> {
  if (market === 'tse') {
    const url = `https://www.twse.com.tw/rwd/zh/afterTrading/STOCK_DAY?date=${y}${pad(m)}01&stockNo=${code}&response=json`;
    return parseTwseStockDay(await fetchJson(url));
  }
  const url = `https://www.tpex.org.tw/www/zh-tw/afterTrading/tradingStock?code=${code}&date=${y}/${pad(m)}/01&response=json`;
  return parseTpexStockDay(await fetchJson(url));
}

/**
 * 回補一檔股票約一年的日 K,並計算指標與訊號。
 * 預設往前抓 13 個月:一年約 245 個交易日,多抓一個月是為了讓 MA60、MACD 等有足夠暖機資料。
 */
export async function backfillStock(
  code: string,
  market: 'tse' | 'otc',
  today: string,
  months = 13,
  log: (msg: string) => void = console.log,
) {
  let total = 0;
  for (const { y, m } of lastMonths(today, months)) {
    const bars = await fetchMonth(code, market, y, m);
    if (bars.length > 0) await upsertBars(code, bars);
    total += bars.length;
  }
  const r = await computeAndStore(code);
  log(`${code} 回補 ${total} 根日 K,指標已計算(${r.bars} 根),今日訊號 ${r.signals} 則`);
  return total;
}
