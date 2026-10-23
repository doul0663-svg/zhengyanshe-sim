import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ADVICE_PATTERN, looksSimplified } from '@zys/shared';
import { db } from './db';

/**
 * AI 分析的處理程式:不斷檢查資料庫的 ai_jobs 佇列,有人在網站按「產生分析」就用 Claude Code(你的訂閱登入狀態)處理,
 * 把結果寫進 ai_analyses,網站就會顯示。可以跑在手機(Termux)或電腦上,同一時間只要有一個在跑即可。
 *
 * 用法:npm run ai-runner -w @zys/worker
 * 環境變數:AI_CLAUDE_BIN(claude 指令的位置,預設 claude)、AI_MODEL(預設 sonnet)。
 *
 * 每個工作都是單次問答:不開工具、不存對話紀錄,在空的暫存資料夾執行(不會讀到任何專案檔案或設定)。
 */
const CLAUDE = process.env.AI_CLAUDE_BIN || 'claude';
const MODEL = process.env.AI_MODEL || 'sonnet';
const POLL_MS = 6_000;
const HEARTBEAT_MS = 30_000;
const JOB_TIMEOUT_MS = 5 * 60_000;
const STALE_RUNNING_MS = 8 * 60_000;
const RUNNER_KEY = '__runner__';

const log = (...a: unknown[]) => console.log(new Date().toLocaleTimeString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false }), ...a);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const workDir = join(tmpdir(), 'zys-ai-runner');
mkdirSync(workDir, { recursive: true });

function runClaude(system: string, prompt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(CLAUDE, ['-p', '--model', MODEL, '--system-prompt', system, '--tools', '', '--no-session-persistence', '--disable-slash-commands', '--output-format', 'text'], {
      cwd: workDir,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let out = '';
    let err = '';
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error('Claude 處理逾時(超過 5 分鐘)'));
    }, JOB_TIMEOUT_MS);
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', (e) => {
      clearTimeout(timer);
      reject(new Error(`無法執行 ${CLAUDE}:${e.message}(Claude Code 是否已安裝並登入?)`));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0 && out.trim()) resolve(out.trim());
      else reject(new Error(`Claude 結束代碼 ${code}:${(err || out).trim().slice(0, 300)}`));
    });
    child.stdin.end(prompt);
  });
}

async function heartbeat() {
  await db.from('ai_jobs').upsert({ cache_key: RUNNER_KEY, layer: 'runner', status: 'done', updated_at: new Date().toISOString() });
}

async function resetStale() {
  const cutoff = new Date(Date.now() - STALE_RUNNING_MS).toISOString();
  await db.from('ai_jobs').update({ status: 'pending', updated_at: new Date().toISOString() }).eq('status', 'running').lt('updated_at', cutoff);
}

async function claimNext(): Promise<{ cache_key: string; layer: string; system_prompt: string; prompt: string } | null> {
  const { data, error } = await db.from('ai_jobs').select('cache_key, layer, system_prompt, prompt').eq('status', 'pending').neq('cache_key', RUNNER_KEY).order('created_at').limit(1);
  if (error) throw new Error(`讀取佇列失敗: ${error.message}`);
  const job = data?.[0];
  if (!job) return null;
  // 搶單:只有狀態還是 pending 才改成 running,避免兩個處理程式同時做同一件事
  const { data: won } = await db.from('ai_jobs').update({ status: 'running', updated_at: new Date().toISOString() }).eq('cache_key', job.cache_key).eq('status', 'pending').select('cache_key');
  return won && won.length > 0 ? (job as { cache_key: string; layer: string; system_prompt: string; prompt: string }) : null;
}

async function handle(job: { cache_key: string; layer: string; system_prompt: string; prompt: string }) {
  log(`處理 ${job.cache_key}(${job.layer})`);
  try {
    let text = await runClaude(job.system_prompt, job.prompt);
    if (!job.cache_key.startsWith('trade:') && ADVICE_PATTERN.test(text)) {
      log('出現買賣建議用語,要求重寫一次');
      text = await runClaude(job.system_prompt, `${job.prompt}\n\n【上一版的問題】出現了買賣、目標價或停損之類的建議用語。請改寫整份,把這類內容全部換成「值得思考的問題」與「觀察條件」。`);
    }
    // 語言檢查:模型偶爾會跑出簡體中文,發現就要求用臺灣繁體重寫(最多兩次),還是簡體就不收下
    for (let i = 0; i < 2 && looksSimplified(text); i++) {
      log('出現簡體中文,要求改用繁體中文重寫');
      text = await runClaude(job.system_prompt, `${job.prompt}\n\n【上一版的問題】內容出現了簡體中文。請整份改用「臺灣用字的繁體中文」重寫,所有字都必須是繁體,不可夾雜簡體字。`);
    }
    if (looksSimplified(text)) throw new Error('AI 回覆一直出現簡體中文,請稍後再試一次');
    const { error } = await db.from('ai_analyses').upsert({ cache_key: job.cache_key, layer: job.layer, content: text, model: `claude-code:${MODEL}`, input_tokens: null, output_tokens: null });
    if (error) throw new Error(`寫入結果失敗: ${error.message}`);
    await db.from('ai_jobs').update({ status: 'done', content: null, error: null, updated_at: new Date().toISOString() }).eq('cache_key', job.cache_key);
    log(`完成 ${job.cache_key}(${text.length} 字)`);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    log(`失敗 ${job.cache_key}:${msg}`);
    await db.from('ai_jobs').update({ status: 'error', error: msg.slice(0, 500), updated_at: new Date().toISOString() }).eq('cache_key', job.cache_key);
  }
}

log(`AI 分析處理程式啟動(模型 ${MODEL},指令 ${CLAUDE})`);
// 心跳獨立計時:處理一個工作可能要好幾分鐘,期間網站仍要看得到「處理程式有在跑」
setInterval(() => void heartbeat().catch(() => {}), HEARTBEAT_MS);
void heartbeat().catch(() => {});
let lastStale = 0;
for (;;) {
  try {
    if (Date.now() - lastStale >= 60_000) {
      lastStale = Date.now();
      await resetStale();
    }
    const job = await claimNext();
    if (job) {
      await handle(job);
      continue;
    }
  } catch (e) {
    log('錯誤:', e instanceof Error ? e.message : e);
  }
  await sleep(POLL_MS);
}
