import { env } from './env';

const UA = 'Mozilla/5.0 (compatible; zhengyanshe-edu/1.0)';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 對證交所 / 櫃買的請求一律串行並保持間隔,避免被封鎖。 */
let lastAt = 0;
let chain: Promise<unknown> = Promise.resolve();

function throttled<T>(url: string, read: (res: Response) => Promise<T>): Promise<T> {
  const run = async () => {
    let lastErr: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      const wait = lastAt + env.twseMinGapMs - Date.now();
      if (wait > 0) await sleep(wait);
      lastAt = Date.now();
      try {
        const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(45_000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await read(res);
      } catch (e) {
        lastErr = e;
        await sleep(1000 * 2 ** attempt);
      }
    }
    throw new Error(`請求失敗(已重試 3 次): ${url} — ${lastErr instanceof Error ? lastErr.message : lastErr}`);
  };
  const p = chain.then(run, run);
  chain = p.catch(() => undefined);
  return p;
}

export const fetchJson = (url: string): Promise<unknown> => throttled(url, (r) => r.json());
/** 回傳原始文字(例如 CSV);期交所的檔案開頭可能有 BOM,由呼叫端的解析函式處理。 */
export const fetchText = (url: string): Promise<string> => throttled(url, (r) => r.text());
