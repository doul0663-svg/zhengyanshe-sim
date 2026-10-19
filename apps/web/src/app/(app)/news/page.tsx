/** 新聞:精選財經媒體的連結,點了在新分頁開啟媒體官網;本平台不轉載、不抓取內容。 */
const SOURCES = [
  {
    name: '經濟日報',
    en: 'Economic Daily News',
    mark: '經',
    accent: '#1d4e89',
    url: 'https://money.udn.com/money/index',
    desc: '台股盤勢、產業動態與國際財經,每日更新。適合盤前盤後快速掌握市場重點。',
    tags: ['台股', '產業', '國際'],
  },
  {
    name: '工商時報',
    en: 'Commercial Times',
    mark: '工',
    accent: '#b8412f',
    url: 'https://www.ctee.com.tw/',
    desc: '證券、財經與兩岸產業新聞,對上市櫃公司與法說會的報導較為詳盡。',
    tags: ['證券', '公司', '兩岸'],
  },
  {
    name: '商業週刊',
    en: 'Business Weekly',
    mark: '商',
    accent: '#168a5c',
    url: 'https://www.businessweekly.com.tw/',
    desc: '深度專題、管理與投資觀點。適合想了解產業趨勢與企業背後脈絡的長線閱讀。',
    tags: ['專題', '管理', '投資'],
  },
] as const;

export default function NewsPage() {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-bold">新聞</h1>
        <p className="mt-1 text-sm text-ink-soft">精選三家財經媒體,點選後會在新分頁開啟官方網站閱讀。</p>
      </header>

      <div className="grid gap-4 md:grid-cols-3">
        {SOURCES.map((s) => (
          <a
            key={s.name}
            href={s.url}
            target="_blank"
            rel="noopener noreferrer"
            className="card group flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg"
          >
            <div className="h-1.5" style={{ background: s.accent }} />
            <div className="flex flex-1 flex-col p-5">
              <div className="flex items-center gap-3">
                <span className="flex h-12 w-12 items-center justify-center rounded-xl text-2xl font-bold text-white" style={{ background: s.accent }} aria-hidden>
                  {s.mark}
                </span>
                <div>
                  <h2 className="text-lg font-bold leading-tight">{s.name}</h2>
                  <p className="text-xs text-ink-faint">{s.en}</p>
                </div>
              </div>
              <p className="mt-4 flex-1 text-sm leading-relaxed text-ink-soft">{s.desc}</p>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {s.tags.map((t) => (
                  <span key={t} className="rounded-full bg-paper px-2.5 py-0.5 text-xs text-ink-soft">
                    {t}
                  </span>
                ))}
              </div>
              <p className="mt-5 text-sm font-medium group-hover:underline" style={{ color: s.accent }}>
                前往閱讀 <span aria-hidden>↗</span>
              </p>
            </div>
          </a>
        ))}
      </div>

      <p className="text-xs text-ink-faint">新聞內容版權屬各媒體所有,部分文章需訂閱或登入才能閱讀。新聞只是資訊參考,不構成買賣建議。</p>
    </div>
  );
}
