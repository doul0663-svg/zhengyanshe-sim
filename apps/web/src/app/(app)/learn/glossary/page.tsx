'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { GLOSSARY, ALL_TERMS } from '@/lib/glossary';
import { lessonHref } from '../data';

/** 名詞小字典：課文中的專有名詞全部列在這裡，可以搜尋。內容在 lib/glossary.ts。 */
export default function GlossaryPage() {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string>('all');
  const groups = useMemo(() => {
    const t = q.trim().toLowerCase();
    return GLOSSARY.filter((g) => cat === 'all' || g.title === cat)
      .map((g) => ({
        ...g,
        terms: g.terms.filter((x) => !t || [x.term, ...(x.alias ?? [])].some((w) => w.toLowerCase().includes(t)) || x.def.includes(t)),
      }))
      .filter((g) => g.terms.length > 0);
  }, [q, cat]);

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <p className="text-body-sm">
          <Link href="/learn" className="text-brand hover:underline">
            ← 回學習
          </Link>
        </p>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h1 className="text-h1">名詞小字典</h1>
          <p className="num text-body-sm text-ink-mute">共 {ALL_TERMS.length} 個名詞</p>
        </div>
        <p className="max-w-[46rem] text-body text-ink-soft">看課文時，有虛線的詞點一下就會跳出解釋；想一次查，就來這裡找。</p>
      </header>

      <div className="card space-y-3 p-4">
        <input className="input" type="search" placeholder="輸入名詞，例如：殖利率、KD" value={q} onChange={(e) => setQ(e.target.value)} aria-label="搜尋名詞" />
        <div className="flex flex-wrap gap-2" aria-label="名詞分類">
          {['all', ...GLOSSARY.map((g) => g.title)].map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={cat === c}
              onClick={() => setCat(c)}
              className={`min-h-10 rounded-full border px-3.5 text-body-sm transition-colors ${cat === c ? 'border-brand bg-brand text-white' : 'border-line text-ink-soft hover:border-brand hover:text-brand'}`}
            >
              {c === 'all' ? '全部' : c}
            </button>
          ))}
        </div>
      </div>

      {groups.length === 0 && <p className="card p-5 text-body text-ink-mute">找不到「{q}」。可以換個說法，或到反應區告訴我們想加哪個名詞。</p>}

      {groups.map((g) => (
        <section key={g.title} className="card p-5 sm:p-6" aria-labelledby={`g-${g.title}`}>
          <h2 id={`g-${g.title}`} className="text-h2 text-ink">
            {g.title}
          </h2>
          <dl className="mt-3 grid gap-x-8 sm:grid-cols-2">
            {g.terms.map((t) => (
              <div key={t.term} className="border-t border-line-soft py-3">
                <dt className="font-bold text-ink">
                  {t.term}
                  {t.alias && t.alias.length > 0 && <span className="ml-2 text-body-sm font-normal text-ink-mute">相關：{t.alias.join('、')}</span>}
                </dt>
                <dd className="mt-1 text-body-sm leading-6 text-ink-soft">
                  {t.def}
                  {t.lesson && (
                    <>
                      {' '}
                      <Link href={lessonHref(t.lesson)} className="whitespace-nowrap font-medium text-brand hover:underline">
                        看課程 →
                      </Link>
                    </>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
