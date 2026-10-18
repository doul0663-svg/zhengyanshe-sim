import { buildExCh, chunk, parseMisResponse, type ParsedQuote } from '@zys/shared';
import { env } from './env';

const UA = 'Mozilla/5.0 (compatible; zhengyanshe-edu/1.0)';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 同網域請求間隔,避免被證交所封鎖。 */
let lastRequestAt = 0;
async function throttle() {
  const wait = lastRequestAt + env.twseMinGapMs - Date.now();
  if (wait > 0) await sleep(wait);
  lastRequestAt = Date.now();
}

async function fetchBatch(exCh: string): Promise<ParsedQuote[]> {
  const url = `https://mis.twse.com.tw/stock/api/getStockInfo.jsp?ex_ch=${exCh}&json=1&delay=0`;
  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await throttle();
      const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return parseMisResponse(await res.json());
    } catch (e) {
      lastErr = e;
      await sleep(1000 * 2 ** attempt); // 指數退避 1s、2s、4s
    }
  }
  throw lastErr;
}

/** 取得多檔報價(每批最多 20 檔)。單一批次失敗會拋錯,由呼叫端記錄。 */
export async function fetchQuotes(stocks: { code: string; market: 'tse' | 'otc' }[]): Promise<ParsedQuote[]> {
  const out: ParsedQuote[] = [];
  for (const group of chunk(stocks, 20)) out.push(...(await fetchBatch(buildExCh(group))));
  return out;
}
