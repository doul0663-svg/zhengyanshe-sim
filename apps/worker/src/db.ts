import { createClient } from '@supabase/supabase-js';
import { env } from './env';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * 對資料庫的請求遇到網路錯誤(連線逾時、被重設)或伺服器暫時錯誤(5xx、429)時自動重試,
 * 最多 4 次,間隔 1、2、4 秒。讓 worker 長期無人看管時,不會因為偶發的網路問題中斷。
 */
const retryFetch: typeof fetch = async (input, init) => {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(input, init);
      if (res.status < 500 && res.status !== 429) return res;
      lastErr = new Error(`HTTP ${res.status}`);
    } catch (e) {
      lastErr = e;
    }
    await sleep(1000 * 2 ** attempt);
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
};

/** service role:繞過 RLS,只能在 worker 使用,絕不可進入前端。 */
export const db = createClient(env.supabaseUrl, env.serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: retryFetch },
});

export async function logJob(job: string, status: 'success' | 'failed', message?: string) {
  const { error } = await db.from('job_runs').insert({ job, status, message, finished_at: new Date().toISOString() });
  if (error) console.error('[job_runs] 寫入失敗:', error.message);
}
