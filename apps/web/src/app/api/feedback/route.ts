import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const CATEGORIES = ['bug', 'idea', 'question', 'other'] as const;
const DAILY_LIMIT = 5;
const MAX_LEN = 1000;
const NOT_READY = '反應區還沒啟用（資料表尚未建立），請通知管理員。';

async function whoAmI() {
  const session = await createClient();
  const { data: auth } = await session.auth.getUser();
  if (!auth.user) return null;
  const { data: me } = await session.from('profiles').select('role, display_name').eq('id', auth.user.id).maybeSingle();
  return { id: auth.user.id, admin: me?.role === 'admin', name: (me?.display_name as string | undefined) ?? '' };
}

/** 會員:自己送出的意見與處理狀態。管理員:所有人的意見(含送出者名稱)。 */
export async function GET() {
  const me = await whoAmI();
  if (!me) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const db = createAdminClient();
  let q = db.from('feedback').select('id, user_id, category, message, page, status, reply, created_at, handled_at').order('created_at', { ascending: false }).limit(200);
  if (!me.admin) q = q.eq('user_id', me.id);
  const { data, error } = await q;
  if (error) return NextResponse.json({ error: 'not_ready', message: NOT_READY }, { status: 503 });
  let names = new Map<string, string>();
  if (me.admin && data && data.length > 0) {
    const ids = [...new Set(data.map((r) => r.user_id as string))];
    const { data: ps } = await db.from('profiles').select('id, display_name').in('id', ids);
    names = new Map((ps ?? []).map((p) => [p.id as string, p.display_name as string]));
  }
  return NextResponse.json({
    admin: me.admin,
    items: (data ?? []).map((r) => ({ id: r.id, category: r.category, message: r.message, page: r.page, status: r.status, reply: r.reply, createdAt: r.created_at, handledAt: r.handled_at, mine: r.user_id === me.id, author: me.admin ? (names.get(r.user_id as string) ?? '') : undefined })),
  });
}

/** 會員送出一則意見(每人每天 5 則,管理員不限)。 */
export async function POST(request: Request) {
  const me = await whoAmI();
  if (!me) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { category?: string; message?: string; page?: string } | null;
  const message = (body?.message ?? '').trim();
  const category = CATEGORIES.includes(body?.category as (typeof CATEGORIES)[number]) ? (body!.category as string) : 'other';
  if (message.length < 5) return NextResponse.json({ error: 'too_short', message: '請至少寫 5 個字，讓我們知道發生什麼事。' }, { status: 400 });
  if (message.length > MAX_LEN) return NextResponse.json({ error: 'too_long', message: `最多 ${MAX_LEN} 字。` }, { status: 400 });
  const page = (body?.page ?? '').slice(0, 120) || null;
  const db = createAdminClient();
  if (!me.admin) {
    const since = new Date(Date.now() - 24 * 3600_000).toISOString();
    const { count, error } = await db.from('feedback').select('id', { count: 'exact', head: true }).eq('user_id', me.id).gte('created_at', since);
    if (error) return NextResponse.json({ error: 'not_ready', message: NOT_READY }, { status: 503 });
    if ((count ?? 0) >= DAILY_LIMIT) return NextResponse.json({ error: 'limit', message: `一天最多送出 ${DAILY_LIMIT} 則，明天再來。` }, { status: 429 });
  }
  const { error } = await db.from('feedback').insert({ user_id: me.id, category, message, page });
  if (error) return NextResponse.json({ error: 'not_ready', message: NOT_READY }, { status: 503 });
  return NextResponse.json({ ok: true });
}

/** 管理員:標記處理狀態、寫回覆。 */
export async function PATCH(request: Request) {
  const me = await whoAmI();
  if (!me) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  if (!me.admin) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const body = (await request.json().catch(() => null)) as { id?: number; status?: string; reply?: string } | null;
  if (!body || !Number.isInteger(body.id)) return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  const patch: Record<string, unknown> = {};
  if (body.status === 'new' || body.status === 'done') {
    patch.status = body.status;
    patch.handled_at = body.status === 'done' ? new Date().toISOString() : null;
  }
  if (typeof body.reply === 'string') patch.reply = body.reply.trim().slice(0, 1000) || null;
  if (Object.keys(patch).length === 0) return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  const { error } = await createAdminClient().from('feedback').update(patch).eq('id', body.id);
  if (error) return NextResponse.json({ error: 'db' }, { status: 500 });
  return NextResponse.json({ ok: true });
}
