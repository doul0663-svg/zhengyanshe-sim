import { NextResponse } from 'next/server';
import { SYSTEM_PROMPT, TRADE_SYSTEM_PROMPT, layerInstruction, type Layer } from '@zys/shared';
import { fetchAnnouncements, formatClues, matchHeadlines } from '@/lib/aiSources';
import { createClient } from '@/lib/supabase/server';

export const maxDuration = 30;
export const dynamic = 'force-dynamic';

const MAX_BRIEF = 14_000;
/** 分析程式的心跳:超過這麼久沒更新,畫面就提示「分析程式沒有在執行」 */
const RUNNER_ALIVE_MS = 90_000;
const RUNNER_KEY = '__runner__';

interface Body {
  layer: Layer;
  /** 快取鍵,例 market:2026-10-19 / industry:2026-10-19:24 / stock:2026-10-19:2330 */
  key: string;
  brief: string;
  /** 前面幾層的分析結果(個股層會一起讀,不重新生成) */
  context?: string;
  /** 個股層:新聞比對關鍵字與公告代號 */
  keywords?: string[];
  codes?: string[];
  force?: boolean;
}

const json = (body: unknown, status = 200) => NextResponse.json(body, { status });

/**
 * AI 分析走「工作佇列」:這裡只負責把完整指令排進 ai_jobs,由手機(或電腦)上的分析程式用 Claude Code(訂閱登入)處理後寫回。
 * POST 排隊(已有今天的結果就直接回傳);GET ?key=... 查進度。
 */
export async function POST(request: Request) {
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return json({ error: 'bad_request', message: '請求格式錯誤' }, 400);
  }
  if (!['market', 'industry', 'stock', 'trade'].includes(body.layer) || !body.key || typeof body.brief !== 'string' || body.brief.length < 20) {
    return json({ error: 'bad_request', message: '缺少必要資料' }, 400);
  }

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return json({ error: 'unauthorized', message: '請先登入' }, 401);

  // 1. 今天已經有結果:直接回傳,不用排隊
  if (!body.force) {
    const { data: hit } = await supabase.from('ai_analyses').select('content, model, created_at').eq('cache_key', body.key).maybeSingle();
    if (hit) return json({ status: 'done', content: hit.content, cached: true, model: hit.model });
  }

  // 2. 已經在排隊或處理中:不重複排
  const { data: job } = await supabase.from('ai_jobs').select('status').eq('cache_key', body.key).maybeSingle();
  if (job && (job.status === 'pending' || job.status === 'running') && !body.force) return json({ status: job.status, runner: await runnerAlive(supabase) });

  // 3. 組完整指令後排隊
  const inst = layerInstruction(body.layer);
  const parts: string[] = [];
  if (body.context) parts.push(`【前面層級的分析(請承接,不要重寫)】\n${body.context.slice(0, 6000)}`);
  parts.push(body.brief.slice(0, MAX_BRIEF));
  if (body.layer === 'stock') {
    const [news, mops] = await Promise.all([matchHeadlines(body.keywords ?? []), fetchAnnouncements(body.codes ?? [])]);
    parts.push(formatClues(news, mops));
  }
  parts.push(inst.text);

  const { error } = await supabase.from('ai_jobs').upsert({
    cache_key: body.key,
    layer: body.layer === 'trade' ? 'stock' : body.layer,
    system_prompt: body.layer === 'trade' ? TRADE_SYSTEM_PROMPT : SYSTEM_PROMPT,
    prompt: parts.join('\n\n'),
    status: 'pending',
    content: null,
    error: null,
    updated_at: new Date().toISOString(),
  });
  if (error) return json({ error: 'db', message: `排隊失敗(是否已建立 ai_jobs 資料表?):${error.message}` }, 500);
  return json({ status: 'pending', runner: await runnerAlive(supabase) });
}

export async function GET(request: Request) {
  const key = new URL(request.url).searchParams.get('key');
  if (!key) return json({ error: 'bad_request', message: '缺少 key' }, 400);
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return json({ error: 'unauthorized', message: '請先登入' }, 401);

  const { data: hit } = await supabase.from('ai_analyses').select('content, model').eq('cache_key', key).maybeSingle();
  const { data: job } = await supabase.from('ai_jobs').select('status, error, updated_at').eq('cache_key', key).maybeSingle();
  if (job?.status === 'error') return json({ status: 'error', message: job.error ?? 'AI 處理失敗' });
  if (hit && (!job || job.status === 'done')) return json({ status: 'done', content: hit.content, cached: false, model: hit.model });
  return json({ status: job?.status ?? 'missing', runner: await runnerAlive(supabase) });
}

async function runnerAlive(supabase: Awaited<ReturnType<typeof createClient>>): Promise<boolean> {
  const { data } = await supabase.from('ai_jobs').select('updated_at').eq('cache_key', RUNNER_KEY).maybeSingle();
  return !!data && Date.now() - new Date(data.updated_at as string).getTime() < RUNNER_ALIVE_MS;
}
