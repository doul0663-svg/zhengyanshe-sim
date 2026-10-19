import { NextResponse } from 'next/server';
import { ADVICE_PATTERN, SYSTEM_PROMPT, layerInstruction, type Layer } from '@/lib/aiPrompts';
import { fetchAnnouncements, formatClues, matchHeadlines } from '@/lib/aiSources';
import { createClient } from '@/lib/supabase/server';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const MODEL = process.env.AI_MODEL || 'claude-sonnet-5-5';
const DAILY_LIMIT = Number(process.env.AI_DAILY_LIMIT || 60);
const MAX_BRIEF = 14_000;

interface Body {
  layer: Layer;
  /** 快取鍵,例 market:2026-10-19 / industry:2026-10-19:半導體業 / stock:2026-10-19:2330 */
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

async function callClaude(apiKey: string, system: string, user: string, maxTokens: number) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: maxTokens,
      system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: user }],
    }),
    signal: AbortSignal.timeout(55_000),
  });
  if (!res.ok) throw new Error(`Claude API ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const j = (await res.json()) as { content?: { type: string; text?: string }[]; usage?: { input_tokens?: number; output_tokens?: number } };
  const text = (j.content ?? []).filter((c) => c.type === 'text').map((c) => c.text ?? '').join('\n').trim();
  return { text, input: j.usage?.input_tokens ?? 0, output: j.usage?.output_tokens ?? 0 };
}

export async function POST(request: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return json({ error: 'not_configured', message: '尚未設定 ANTHROPIC_API_KEY,AI 分析還不能使用。' }, 503);

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return json({ error: 'bad_request', message: '請求格式錯誤' }, 400);
  }
  if (!['market', 'industry', 'stock'].includes(body.layer) || !body.key || typeof body.brief !== 'string' || body.brief.length < 20) {
    return json({ error: 'bad_request', message: '缺少必要資料' }, 400);
  }

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return json({ error: 'unauthorized', message: '請先登入' }, 401);

  // 1. 快取:同一層、同一天、同一對象只算一次
  // 快取表還沒建立時(尚未執行 ai_analyses 的 SQL)仍可使用,只是沒有快取與每日上限,所以每次都會花 token
  let cacheOk = true;
  if (!body.force) {
    const { data: hit, error: hitErr } = await supabase.from('ai_analyses').select('content, model, created_at').eq('cache_key', body.key).maybeSingle();
    if (hitErr) cacheOk = false;
    else if (hit) return json({ content: hit.content, cached: true, model: hit.model, createdAt: hit.created_at });
  }

  // 2. 每日呼叫上限(只擋額外花費)
  const startOfDay = new Date(`${new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' })}T00:00:00+08:00`).toISOString();
  const { count, error: cntErr } = await supabase.from('ai_analyses').select('cache_key', { count: 'exact', head: true }).gte('created_at', startOfDay);
  if (cntErr) cacheOk = false;
  if (cacheOk && (count ?? 0) >= DAILY_LIMIT) return json({ error: 'limit', message: `今天的 AI 分析次數已達上限(${DAILY_LIMIT} 次),明天再試,或調高 AI_DAILY_LIMIT。` }, 429);

  // 3. 組指令
  const inst = layerInstruction(body.layer);
  const parts: string[] = [];
  if (body.context) parts.push(`【前面層級的分析(請承接,不要重寫)】\n${body.context.slice(0, 6000)}`);
  parts.push(body.brief.slice(0, MAX_BRIEF));
  if (body.layer === 'stock') {
    const [news, mops] = await Promise.all([matchHeadlines(body.keywords ?? []), fetchAnnouncements(body.codes ?? [])]);
    parts.push(formatClues(news, mops));
  }
  parts.push(inst.text);
  const user = parts.join('\n\n');

  // 4. 呼叫(含買賣建議用語檢查,命中就要求改寫一次)
  try {
    let r = await callClaude(apiKey, SYSTEM_PROMPT, user, inst.maxTokens);
    let flagged = false;
    if (ADVICE_PATTERN.test(r.text)) {
      const retry = await callClaude(apiKey, SYSTEM_PROMPT, `${user}\n\n【上一版的問題】出現了買賣、目標價或停損之類的建議用語。請改寫整份,把這類內容全部換成「值得思考的問題」與「觀察條件」。`, inst.maxTokens);
      r = { text: retry.text, input: r.input + retry.input, output: r.output + retry.output };
      flagged = ADVICE_PATTERN.test(r.text);
    }
    if (!r.text) return json({ error: 'empty', message: 'AI 沒有回傳內容,請稍後再試。' }, 502);

    if (cacheOk) await supabase.from('ai_analyses').upsert({ cache_key: body.key, layer: body.layer, content: r.text, model: MODEL, input_tokens: r.input, output_tokens: r.output });
    return json({ content: r.text, cached: false, model: MODEL, usage: { input: r.input, output: r.output }, flagged });
  } catch (e) {
    return json({ error: 'upstream', message: e instanceof Error ? e.message : String(e) }, 502);
  }
}
