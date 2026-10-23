import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/**
 * 會員名單(含學號與 Email),只有管理員能看。
 * 先用登入狀態確認是管理員,再用伺服器端的管理權限讀取;一般會員的網頁讀不到學號與他人 Email。
 */
export async function GET() {
  const session = await createClient();
  const { data: auth } = await session.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { data: me } = await session.from('profiles').select('role').eq('id', auth.user.id).maybeSingle();
  if (me?.role !== 'admin') return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const db = createAdminClient();
  const { data: profiles, error } = await db.from('profiles').select('id, display_name, student_id, role, is_active, created_at').order('created_at');
  if (error) return NextResponse.json({ error: 'db' }, { status: 500 });
  const emails = new Map<string, string>();
  const { data: users } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
  for (const u of users?.users ?? []) emails.set(u.id, u.email ?? '');
  return NextResponse.json({
    members: (profiles ?? []).map((p) => ({ name: p.display_name, studentId: p.student_id, email: emails.get(p.id as string) ?? '', role: p.role, active: p.is_active, createdAt: p.created_at })),
  });
}
