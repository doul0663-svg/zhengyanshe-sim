export interface Headline {
  title: string;
  link: string;
  /** ISO 時間(台北時間的來源已補上 +08:00) */
  time: string;
  tag: string;
  /** 摘要(來自訂閱源的 description,去掉網頁標籤) */
  summary?: string;
  /** 文章主圖(取自文章頁的 og:image;抓不到或只是網站標誌就沒有) */
  image?: string;
}

const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .trim();

const pick = (block: string, tag: string) => {
  const m = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(block);
  return m ? decode(m[1]!) : '';
};

/** 時間字串轉 ISO:有時區的照用;像 2026-10-19T19:36:11 這種沒有時區的視為台北時間 */
function toIso(raw: string): string {
  if (!raw) return '';
  const hasZone = /(Z|[+-]\d{2}:?\d{2}|GMT|UTC)$/i.test(raw);
  const d = new Date(!hasZone && /^\d{4}-\d{2}-\d{2}T/.test(raw) ? `${raw}+08:00` : raw);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString();
}

/** 解析 RSS 2.0 的 item(標題、連結、時間)。只接受 http(s) 連結。 */
export function parseRss(xml: string, tag: string): Headline[] {
  const out: Headline[] = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const block = m[1]!;
    const title = pick(block, 'title');
    const link = pick(block, 'link');
    if (!title || !/^https?:\/\//.test(link)) continue;
    const summary = pick(block, 'description').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90);
    out.push({ title, link, time: toIso(pick(block, 'pubDate')), tag, summary: summary || undefined });
  }
  return out;
}

/**
 * 抓多個 RSS,合併、去重、依時間新到舊排序後取前 limit 筆。
 * 單一來源失敗(逾時、被擋)不影響其他來源;全部失敗回傳空陣列,畫面會顯示備用提示。
 */
export async function fetchHeadlines(feeds: { url: string; tag: string }[], limit: number): Promise<Headline[]> {
  const results = await Promise.all(
    feeds.map(async (f) => {
      try {
        const res = await fetch(f.url, {
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; zys-news/1.0)', Accept: 'application/rss+xml, application/xml, text/xml' },
          signal: AbortSignal.timeout(8000),
          next: { revalidate: 600 },
        });
        if (!res.ok) return [];
        return parseRss(await res.text(), f.tag);
      } catch {
        return [];
      }
    }),
  );
  const seen = new Set<string>();
  return results
    .flat()
    .filter((h) => (seen.has(h.link) ? false : (seen.add(h.link), true)))
    .sort((a, b) => b.time.localeCompare(a.time))
    .slice(0, limit);
}

const GENERIC_IMAGE = /(logo|moneyudn\.jpg|default|placeholder|favicon)/i;

/** 從文章頁取 og:image(主圖)。逾時、被擋、或只是網站標誌就回傳 undefined。 */
async function fetchOgImage(url: string): Promise<string | undefined> {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; zys-news/1.0)', Accept: 'text/html' },
      signal: AbortSignal.timeout(5000),
      next: { revalidate: 86_400 },
    });
    if (!res.ok) return undefined;
    const html = (await res.text()).slice(0, 120_000);
    const m = /<meta[^>]+property=["']og:image["'][^>]*content=["']([^"']+)["']/i.exec(html) ?? /<meta[^>]+content=["']([^"']+)["'][^>]*property=["']og:image["']/i.exec(html);
    const img = m?.[1]?.trim();
    if (!img || !/^https?:\/\//.test(img) || GENERIC_IMAGE.test(img)) return undefined;
    return img;
  } catch {
    return undefined;
  }
}

/** 替前 max 則標題補上主圖(同時最多 6 個請求,避免一次打太多)。 */
export async function withImages(items: Headline[], max: number): Promise<Headline[]> {
  const out = [...items];
  let next = 0;
  const worker = async () => {
    while (next < Math.min(max, out.length)) {
      const i = next++;
      out[i] = { ...out[i]!, image: await fetchOgImage(out[i]!.link) };
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return out;
}
