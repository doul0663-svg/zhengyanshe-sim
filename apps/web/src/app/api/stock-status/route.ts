import { NextResponse } from 'next/server';
import { fetchTradingStatus } from '@/lib/aiSources';
import { createClient } from '@/lib/supabase/server';

export const maxDuration = 20;
export const dynamic = 'force-dynamic';

/** 個股是否為注意股票或處置股票(含處置結束日)。需要登入;來源是證交所與櫃買中心的公開資料。 */
export async function GET(request: Request) {
  const code = new URL(request.url).searchParams.get('code') ?? '';
  if (!/^[0-9A-Za-z]{1,12}$/.test(code)) return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  const session = await createClient();
  const { data: auth } = await session.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  return NextResponse.json(await fetchTradingStatus(code));
}
