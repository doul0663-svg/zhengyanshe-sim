import { fetchHeadlines } from './news';

/** 個股層要用到的「消息線索」:新聞標題(依關鍵字比對)與公司重大訊息(官方公告,依代號比對)。 */

const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; zys-ai/1.0)' };

interface Mops {
  code: string;
  name: string;
  date: string;
  subject: string;
}

async function getJson(url: string): Promise<Record<string, string>[]> {
  try {
    const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(10_000), next: { revalidate: 900 } });
    if (!res.ok) return [];
    const j = await res.json();
    return Array.isArray(j) ? j : [];
  } catch {
    return [];
  }
}

const rocToIso = (s: string) => (/^\d{7}$/.test(s) ? `${Number(s.slice(0, 3)) + 1911}-${s.slice(3, 5)}-${s.slice(5, 7)}` : s);
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, 120);

/** 上市與上櫃公司的最新重大訊息中,屬於指定代號的 */
export async function fetchAnnouncements(codes: string[]): Promise<Mops[]> {
  const want = new Set(codes);
  const [tse, otc] = await Promise.all([getJson('https://openapi.twse.com.tw/v1/opendata/t187ap04_L'), getJson('https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap04_O')]);
  const out: Mops[] = [];
  for (const r of tse) {
    const code = (r['公司代號'] ?? '').trim();
    if (want.has(code)) out.push({ code, name: r['公司名稱'] ?? '', date: rocToIso(r['發言日期'] ?? ''), subject: oneLine(r['主旨 '] ?? r['主旨'] ?? '') });
  }
  for (const r of otc) {
    const code = (r['SecuritiesCompanyCode'] ?? '').trim();
    if (want.has(code)) out.push({ code, name: r['CompanyName'] ?? '', date: rocToIso(r['發言日期'] ?? ''), subject: oneLine(r['主旨'] ?? '') });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);
}

const FEEDS = {
  udn: [
    { url: 'https://money.udn.com/rssfeed/news/1001/5591/5612?ch=money', tag: '經濟日報' },
    { url: 'https://money.udn.com/rssfeed/news/1001/5590/5607?ch=money', tag: '經濟日報' },
  ],
  ctee: [
    { url: 'https://www.ctee.com.tw/rss_web/livenews/stock', tag: '工商時報' },
    { url: 'https://www.ctee.com.tw/rss_web/livenews/finance', tag: '工商時報' },
    { url: 'https://www.ctee.com.tw/rss_web/livenews/industry', tag: '工商時報' },
  ],
};

/** 最新標題中,提到任一關鍵字(公司簡稱、代號、產業、同業名稱)的 */
export async function matchHeadlines(keywords: string[]): Promise<{ title: string; link: string; time: string; tag: string }[]> {
  const ks = keywords.map((k) => k.trim()).filter((k) => k.length >= 2);
  if (ks.length === 0) return [];
  const all = await fetchHeadlines([...FEEDS.udn, ...FEEDS.ctee], 80);
  return all.filter((h) => ks.some((k) => h.title.includes(k))).slice(0, 12);
}

export function formatClues(news: Awaited<ReturnType<typeof matchHeadlines>>, mops: Mops[]): string {
  const lines: string[] = [];
  lines.push('【新聞線索】(僅標題,來自經濟日報、工商時報最新訂閱源,涵蓋有限)');
  lines.push(...(news.length ? news.map((n) => `  - [${n.tag}] ${n.title}(${n.time.slice(0, 10)})`) : ['  - 沒有找到提到本檔或同業的標題']));
  lines.push('【公司重大訊息】(公開資訊觀測站,僅主旨,只含最近一個公布日)');
  lines.push(...(mops.length ? mops.map((m) => `  - ${m.name}(${m.code}) ${m.date}:${m.subject}`) : ['  - 沒有找到本檔或同業的公告']));
  return lines.join('\n');
}
