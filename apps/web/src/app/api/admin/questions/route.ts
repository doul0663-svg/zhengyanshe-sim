import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/** 管理員隱藏(或恢復)大家問過的某一則問題,避免不當內容一直顯示。 */
export async function POST(request: Request) {
  const session = await createClient();
  const { data: auth } = await session.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { data: me } = await session.from('profiles').select('role').eq('id', auth.user.id).maybeSingle();
  if (me?.role !== 'admin') return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const body = (await request.json().catch(() => null)) as { id?: number; hidden?: boolean } | null;
  if (!body || !Number.isInteger(body.id) || typeof body.hidden !== 'boolean') return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  const { error } = await createAdminClient().from('ai_questions').update({ hidden: body.hidden }).eq('id', body.id);
  if (error) return NextResponse.json({ error: 'db' }, { status: 500 });
  return NextResponse.json({ ok: true });
}
