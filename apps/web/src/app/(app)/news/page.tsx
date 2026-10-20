import { fetchHeadlines, withImages, type Headline } from '@/lib/news';

/** 每 10 分鐘重新抓一次各媒體公開的訂閱源(RSS);只列標題、摘要與主圖,點了在新分頁開啟原站。 */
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

const CW = { name: '天下雜誌', en: 'CommonWealth Magazine', mark: '天', accent: '#168a5c', home: 'https://www.cw.com.tw/' };
const WITH_IMAGE = 8;

const timeText = (iso: string) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d).map((x) => [x.type, x.value]),
  );
  return `${p.month}/${p.day} ${p.hour}:${p.minute}`;
};

export default async function NewsPage() {
  const lists = await Promise.all(SOURCES.map(async (s) => withImages(await fetchHeadlines(s.feeds, 16), WITH_IMAGE)));

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-bold">新聞</h1>
        <p className="mt-1 text-sm text-ink-soft">各財經媒體最新報導,約每 10 分鐘更新;點標題會在新分頁開啟原站閱讀。</p>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        {SOURCES.map((s, i) => (
          <SourceColumn key={s.name} source={s} items={lists[i]!} />
        ))}
      </div>

      <a href={CW.home} target="_blank" rel="noopener noreferrer" className="card group flex items-center gap-4 overflow-hidden p-0 transition hover:shadow-lg">
        <span className="flex h-full min-h-20 w-20 shrink-0 items-center justify-center text-3xl font-bold text-white" style={{ background: CW.accent }} aria-hidden>
          {CW.mark}
        </span>
        <span className="py-4 pr-5">
          <span className="block text-lg font-bold leading-tight">{CW.name}</span>
          <span className="block text-xs text-ink-faint">{CW.en}</span>
          <span className="mt-1 block text-sm text-ink-soft">深度專題與產業觀點。天下雜誌目前沒有提供可用的公開訂閱源,所以這裡直接連到官網。</span>
          <span className="mt-1 block text-sm font-medium group-hover:underline" style={{ color: CW.accent }}>
            前往天下雜誌 <span aria-hidden>↗</span>
          </span>
        </span>
      </a>

      <p className="text-xs text-ink-faint">標題、摘要與圖片來自各媒體公開的訂閱源與文章頁,版權屬各媒體所有,部分文章需訂閱或登入才能閱讀。新聞只是資訊參考,不構成買賣建議。</p>
    </div>
  );
}

function Thumb({ h, accent, mark, size }: { h: Headline; accent: string; mark: string; size: 'lg' | 'sm' }) {
  const box = size === 'lg' ? 'aspect-[16/9] w-full' : 'h-16 w-24 shrink-0';
  return h.image ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={h.image} alt="" loading="lazy" referrerPolicy="no-referrer" className={`${box} rounded-md object-cover`} />
  ) : (
    <span className={`${box} flex items-center justify-center rounded-md text-2xl font-bold text-white/90`} style={{ background: `linear-gradient(135deg, ${accent}, ${accent}aa)` }} aria-hidden>
      {mark}
    </span>
  );
}

function Meta({ h, accent }: { h: Headline; accent: string }) {
  return (
    <span className="mt-1 flex items-center gap-2 text-xs text-ink-faint">
      <span className="rounded px-1.5 py-0.5 text-white" style={{ background: accent }}>
        {h.tag}
      </span>
      <span>{timeText(h.time)}</span>
    </span>
  );
}

function SourceColumn({ source: s, items }: { source: Source; items: Headline[] }) {
  const [top, ...rest] = items;
  return (
    <section className="card overflow-hidden">
      <div className="h-1.5" style={{ background: s.accent }} />
      <a href={s.home} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 p-5 pb-3 hover:opacity-80">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl text-xl font-bold text-white" style={{ background: s.accent }} aria-hidden>
          {s.mark}
        </span>
        <span>
          <span className="block text-lg font-bold leading-tight">{s.name}</span>
          <span className="block text-xs text-ink-faint">{s.en}</span>
        </span>
      </a>

      {!top ? (
        <p className="p-5 pt-2 text-sm text-ink-soft">
          暫時抓不到最新報導,稍後再試,或直接
          <a href={s.home} target="_blank" rel="noopener noreferrer" className="underline">
            前往官網
          </a>
          。
        </p>
      ) : (
        <div className="px-5 pb-4">
          <a href={top.link} target="_blank" rel="noopener noreferrer" className="group block">
            <Thumb h={top} accent={s.accent} mark={s.mark} size="lg" />
            <span className="mt-3 block text-base font-bold leading-snug group-hover:underline">{top.title}</span>
            {top.summary && <span className="mt-1 line-clamp-2 block text-sm text-ink-soft">{top.summary}</span>}
            <Meta h={top} accent={s.accent} />
          </a>

          <ul className="mt-3 divide-y divide-line/70 border-t border-line/70">
            {rest.map((h) => (
              <li key={h.link}>
                <a href={h.link} target="_blank" rel="noopener noreferrer" className="group flex gap-3 py-3">
                  {h.image !== undefined || rest.indexOf(h) < WITH_IMAGE - 1 ? <Thumb h={h} accent={s.accent} mark={s.mark} size="sm" /> : null}
                  <span className="min-w-0">
                    <span className="block text-sm font-medium leading-snug group-hover:underline">{h.title}</span>
                    {h.summary && <span className="mt-0.5 line-clamp-2 block text-xs text-ink-soft">{h.summary}</span>}
                    <Meta h={h} accent={s.accent} />
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
