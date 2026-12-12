import { unstable_cache } from 'next/cache';
import { NextResponse } from 'next/server';
import { fetchAnnouncements, fetchMediaHeadlines, fetchReportHeadlines, matchHeadlines } from '@/lib/aiSources';
import { createClient } from '@/lib/supabase/server';

export const maxDuration = 30;
export const dynamic = 'force-dynamic';

/**
 * 個股「新聞」分頁的資料:公司重大訊息(官方)、媒體報導、外資與法人目標價報導。
 * 全部只取標題與連結,內容由原發布者負責。需要登入。
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code') ?? '';
  const name = (url.searchParams.get('name') ?? '').slice(0, 20);
  if (!/^[0-9A-Za-z]{1,12}$/.test(code) || !name) return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  const session = await createClient();
  const { data: auth } = await session.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  // 共用快取:同一檔的新聞彙整,每 15 分鐘才真的抓一次,大家共用
  const build = unstable_cache(
    async () => {
      const [announcements, media, reports, feed] = await Promise.all([fetchAnnouncements([code]), fetchMediaHeadlines(name, code), fetchReportHeadlines(name, code), matchHeadlines([name])]);
      // 經濟日報、工商時報的訂閱源另外比對,補進媒體報導(以標題去重)
      const seen = new Set(media.map((m) => m.title));
      for (const h of feed) if (!seen.has(h.title)) media.push({ title: h.title, source: h.tag, date: h.time.slice(0, 10), link: h.link });
      media.sort((a, b) => b.date.localeCompare(a.date));
      return { announcements, media: media.slice(0, 14), reports };
    },
    ['stock-news', code, name],
    { revalidate: 900 },
  );
  return NextResponse.json(await build(), { headers: { 'Cache-Control': 'private, max-age=180' } });
}
