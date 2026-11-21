'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CATEGORIES, LESSONS, type Lesson } from '@/lib/lessons';

const STORE = 'zys-learn-done';

/** 學習:用網站上的真實圖表認識常用指標與名詞。只在想學的時候點進來,不影響看盤的畫面。 */
export default function LearnPage() {
  const [cat, setCat] = useState<(typeof CATEGORIES)[number]>('全部');
  const [id, setId] = useState(LESSONS[0]!.id);
  const [done, setDone] = useState<Set<string>>(new Set());
  const lessonRef = useRef<HTMLDivElement>(null);

  // 讀回「已學過」的記號(只記在這台裝置;讀不到就當作都沒學過)和網址上的 ?l=
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORE);
      if (raw) setDone(new Set(JSON.parse(raw) as string[]));
    } catch {
      /* 沒有儲存空間就不記 */
    }
    const l = new URLSearchParams(window.location.search).get('l');
    if (l && LESSONS.some((x) => x.id === l)) setId(l);
  }, []);

  const shown = LESSONS.filter((l) => cat === '全部' || l.category === cat);
  const lesson: Lesson = LESSONS.find((l) => l.id === id) ?? LESSONS[0]!;
  const idx = shown.findIndex((l) => l.id === lesson.id);
  const next = idx >= 0 ? shown[idx + 1] : undefined;

  const pick = useCallback((l: Lesson, scroll = false) => {
    setId(l.id);
    try {
      const u = new URL(window.location.href);
      u.searchParams.set('l', l.id);
      window.history.replaceState(null, '', u);
    } catch {
      /* 不影響使用 */
    }
    if (scroll) setTimeout(() => lessonRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }, []);

  const toggleDone = (lid: string) => {
    const n = new Set(done);
    if (n.has(lid)) n.delete(lid);
    else n.add(lid);
    setDone(n);
    try {
      localStorage.setItem(STORE, JSON.stringify([...n]));
    } catch {
      /* 不影響使用 */
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">學習</h1>
        <p className="mt-1 text-body text-ink-soft">完全沒接觸過也沒關係，從「新手入門」開始。每一課都會告訴你去哪裡找、怎麼看，想學的時候再來，看盤時不會打擾你。</p>
      </div>

      <nav className="tabs" aria-label="課程分類">
        {CATEGORIES.map((c) => (
          <button key={c} type="button" onClick={() => setCat(c)} aria-current={cat === c ? 'page' : undefined} className="tab">
            {c}
          </button>
        ))}
      </nav>

      <div className="grid items-start gap-5 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <ul className="card space-y-1 p-2" aria-label="課程清單">
          {shown.map((l) => (
            <li key={l.id}>
              <button
                type="button"
                onClick={() => pick(l, true)}
                aria-current={l.id === lesson.id ? 'true' : undefined}
                className={`flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${l.id === lesson.id ? 'bg-brand-soft' : 'hover:bg-paper'}`}
              >
                <span className={`mt-2 h-2 w-2 shrink-0 rounded-full ${done.has(l.id) ? 'bg-down' : l.id === lesson.id ? 'bg-brand' : 'bg-line-strong'}`} aria-label={done.has(l.id) ? '已學過' : '尚未學過'} />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-ink">{l.title}</span>
                  <span className="hidden text-body-sm text-ink-mute lg:block">{l.summary}</span>
                </span>
                <span className="mt-0.5 shrink-0 whitespace-nowrap rounded-full border border-line px-2 text-caption text-ink-mute">{l.minutes} 分鐘</span>
              </button>
            </li>
          ))}
          {shown.length === 0 && <li className="px-3 py-3 text-body-sm text-ink-mute">這個分類還沒有課程。</li>}
        </ul>

        <article ref={lessonRef} className="card scroll-mt-20 p-5 sm:p-7" aria-live="polite">
          <p className="text-body-sm text-ink-mute">學習 › {lesson.category}</p>
          <h2 className="mt-1 text-2xl font-bold">{lesson.title}</h2>
          <p className="mt-1 text-body-sm text-ink-mute">約 {lesson.minutes} 分鐘</p>

          {/* 一句話說明:完全沒接觸過的人,先看這一句 */}
          <p className="mt-4 text-lg font-medium leading-8 text-ink">{lesson.plain}</p>

          {/* 在網站哪裡找:照著點就找得到 */}
          <div className="mt-4 rounded-lg bg-paper px-4 py-3">
            <p className="text-body-sm font-medium text-ink-soft">在網站哪裡找（照著點）</p>
            <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-body leading-7 text-ink">
              {lesson.where.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ol>
          </div>

          {lesson.sections.map((s) => (
            <section key={s.h} className="mt-5">
              <h3 className="text-lg font-bold">{s.h}</h3>
              {s.p?.map((t, i) => (
                <p key={i} className="mt-2 text-body leading-7 text-ink">
                  {t}
                </p>
              ))}
              {s.ul && (
                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-body leading-7 text-ink">
                  {s.ul.map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
                </ul>
              )}
              {s.warn && <p className="alert-warn mt-3 text-body-sm leading-6">{s.warn}</p>}
            </section>
          ))}

          <div className="mt-6 flex flex-wrap items-center gap-2">
            <Link href={lesson.link.href} className="btn-primary">
              {lesson.link.label} →
            </Link>
            <button type="button" onClick={() => toggleDone(lesson.id)} aria-pressed={done.has(lesson.id)} className="btn-secondary">
              {done.has(lesson.id) ? '已學過 ✓' : '標記為已學過'}
            </button>
            {next && (
              <button type="button" onClick={() => pick(next, true)} className="btn-ghost">
                下一課：{next.title}
              </button>
            )}
          </div>
          <p className="mt-5 border-t border-line-soft pt-3 text-caption text-ink-mute">{lesson.source}</p>
        </article>
      </div>
    </div>
  );
}
