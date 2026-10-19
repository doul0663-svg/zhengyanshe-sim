import { fetchHeadlines, type Headline } from '@/lib/news';

/** 每 10 分鐘重新抓一次各媒體公開的訂閱源(RSS),只列標題與連結,點了在新分頁開啟原站。 */
export const revalidate = 600;

interface Source {
  name: string;
  en: string;
  mark: string;
  accent: string;
  home: string;
  feeds: { url: string; tag: string }[];
}

const SOURCES: Source[] = [
  {
    name: '經濟日報',
    en: 'Economic Daily News',
    mark: '經',
    accent: '#1d4e89',
    home: 'https://money.udn.com/money/index',
    feeds: [
      { url: 'https://money.udn.com/rssfeed/news/1001/5591/5612?ch=money', tag: '焦點' },
      { url: 'https://money.udn.com/rssfeed/news/1001/5590/5607?ch=money', tag: '股市' },
    ],
  },
  {
    name: '工商時報',
    en: 'Commercial Times',
    mark: '工',
    accent: '#b8412f',
    home: 'https://www.ctee.com.tw/',
    feeds: [
      { url: 'https://www.ctee.com.tw/rss_web/livenews/stock', tag: '證券' },
      { url: 'https://www.ctee.com.tw/rss_web/livenews/finance', tag: '財經' },
      { url: 'https://www.ctee.com.tw/rss_web/livenews/industry', tag: '產業' },
    ],
  },
];

const BUSINESS_WEEKLY = { name: '商業週刊', en: 'Business Weekly', mark: '商', accent: '#168a5c', home: 'https://www.businessweekly.com.tw/' };

const timeText = (iso: string) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d).map((x) => [x.type, x.value]),
  );
  return `${p.month}/${p.day} ${p.hour}:${p.minute}`;
};

export default async function NewsPage() {
  const lists = await Promise.all(SOURCES.map((s) => fetchHeadlines(s.feeds, 14)));

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-bold">新聞</h1>
        <p className="mt-1 text-sm text-ink-soft">各財經媒體最新標題,約每 10 分鐘更新;點標題會在新分頁開啟原站閱讀。</p>
      </header>

      <div className="grid items-start gap-4 lg:grid-cols-3">
        {SOURCES.map((s, i) => (
          <SourceColumn key={s.name} name={s.name} en={s.en} mark={s.mark} accent={s.accent} home={s.home} items={lists[i]!} />
        ))}
        <section className="card overflow-hidden">
          <div className="h-1.5" style={{ background: BUSINESS_WEEKLY.accent }} />
          <Heading {...BUSINESS_WEEKLY} />
          <div className="space-y-3 p-5 pt-3 text-sm text-ink-soft">
            <p>商業週刊目前沒有提供公開的訂閱源,所以暫時無法在這裡列出標題。</p>
            <a href={BUSINESS_WEEKLY.home} target="_blank" rel="noopener noreferrer" className="inline-block font-medium hover:underline" style={{ color: BUSINESS_WEEKLY.accent }}>
              前往商業週刊官網 <span aria-hidden>↗</span>
            </a>
          </div>
        </section>
      </div>

      <p className="text-xs text-ink-faint">標題與連結來自各媒體公開的訂閱源,內容版權屬各媒體所有,部分文章需訂閱或登入才能閱讀。新聞只是資訊參考,不構成買賣建議。</p>
    </div>
  );
}

function Heading({ name, en, mark, accent, home }: { name: string; en: string; mark: string; accent: string; home: string }) {
  return (
    <a href={home} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 p-5 pb-2 hover:opacity-80">
      <span className="flex h-11 w-11 items-center justify-center rounded-xl text-xl font-bold text-white" style={{ background: accent }} aria-hidden>
        {mark}
      </span>
      <span>
        <span className="block text-lg font-bold leading-tight">{name}</span>
        <span className="block text-xs text-ink-faint">{en}</span>
      </span>
    </a>
  );
}

function SourceColumn({ name, en, mark, accent, home, items }: { name: string; en: string; mark: string; accent: string; home: string; items: Headline[] }) {
  return (
    <section className="card overflow-hidden">
      <div className="h-1.5" style={{ background: accent }} />
      <Heading name={name} en={en} mark={mark} accent={accent} home={home} />
      {items.length === 0 ? (
        <p className="p-5 pt-3 text-sm text-ink-soft">
          暫時抓不到最新標題,稍後再試,或直接
          <a href={home} target="_blank" rel="noopener noreferrer" className="underline">
            前往官網
          </a>
          。
        </p>
      ) : (
        <ul className="divide-y divide-line/70 px-5 pb-3">
          {items.map((h) => (
            <li key={h.link}>
              <a href={h.link} target="_blank" rel="noopener noreferrer" className="group block py-2.5">
                <span className="block text-sm font-medium leading-snug group-hover:underline" style={{ textDecorationColor: accent }}>
                  {h.title}
                </span>
                <span className="mt-1 flex items-center gap-2 text-xs text-ink-faint">
                  <span className="rounded px-1.5 py-0.5 text-white" style={{ background: accent }}>
                    {h.tag}
                  </span>
                  <span>{timeText(h.time)}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
