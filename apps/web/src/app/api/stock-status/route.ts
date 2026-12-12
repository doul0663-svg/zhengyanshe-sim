import { unstable_cache } from 'next/cache';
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
  // 共用快取:同一檔的注意/處置狀態,每 30 分鐘才真的向證交所查一次,大家共用(避免多人同時打爆來源)
  const cached = unstable_cache(() => fetchTradingStatus(code), ['stock-status', code], { revalidate: 1800 });
  return NextResponse.json(await cached(), { headers: { 'Cache-Control': 'private, max-age=300' } });
}
