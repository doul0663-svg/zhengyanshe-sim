'use client';

import { LessonWidget } from './widgets';
import { EXTRAS } from './extras';
import Link from 'next/link';
import { useEffect } from 'react';
import { EXAMPLE_NOTE, type LessonSection, type QuizItem } from '@/lib/lessons-types';
import { TRACKS, TRACK_LESSONS, countDone, lessonHref, levelLessons, trackHref, type Entry } from './data';
import { DoneMark, ProgressBar } from './ui';
import { G, GlossScope } from './Glossed';

/** 一堂課：一句話說明 → 在網站哪裡看 → 各段內容（舉例、要注意）→ 單元最後一課附自我檢查 → 上一課／下一課 */
export function LessonView({ entry, done, toggle, mark }: { entry: Entry; done: Set<string>; toggle: (id: string) => void; mark: (id: string) => void }) {
  const { lesson, unit, level, track, index } = entry;
  const list = TRACK_LESSONS[track.id];
  const prev = list[index - 1];
  const next = list[index + 1];
  const unitIdx = level.units.indexOf(unit);
  const posInUnit = unit.lessons.indexOf(lesson);
  const isLastInUnit = posInUnit === unit.lessons.length - 1;
  const isDone = done.has(lesson.id);
  const hasExample = lesson.sections.some((s) => s.ex && s.ex.length > 0);
  const lvLessons = levelLessons(level);
  const otherTrack = TRACKS.find((t) => t.id !== track.id)!;
  // 換課時回到頁首（同一頁只換網址參數，瀏覽器不一定會自己捲回去）
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [lesson.id]);

  return (
    <div className="space-y-4">
      {/* 麵包屑：回目錄 */}
      <nav className="flex flex-wrap items-center gap-x-2 gap-y-1 text-body-sm text-ink-mute" aria-label="目前位置">
        <Link href={trackHref(track.id, unit.id)} className="inline-flex min-h-9 items-center font-medium text-brand hover:underline">
          ← {track.title}目錄
        </Link>
        <span aria-hidden="true">·</span>
        <span>
          {track.levels.length > 1 ? `第 ${level.no} 級 ${level.title} › ` : ''}
          {unit.title}
        </span>
      </nav>

      <div className="grid items-start gap-5 lg:grid-cols-[16.5rem_minmax(0,1fr)] lg:gap-6">
        {/* 電腦：左側本級的課程清單 */}
        <aside className="card hidden p-3 lg:sticky lg:top-24 lg:block lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto" aria-label="本級課程">
          <div className="px-2 pb-2 pt-1">
            <p className="text-caption text-ink-mute">{track.levels.length > 1 ? `第 ${level.no} 級` : track.title}</p>
            <p className="font-serif font-bold leading-snug text-ink">{level.title}</p>
            <div className="mt-2 flex items-center gap-2">
              <ProgressBar value={countDone(lvLessons, done)} total={lvLessons.length} />
              <span className="num shrink-0 text-caption text-ink-mute">
                {countDone(lvLessons, done)}／{lvLessons.length}
              </span>
            </div>
          </div>
          {level.units.map((u) => (
            <div key={u.id} className="mt-2 border-t border-line-soft pt-2">
              <p className="px-2 pb-1 text-caption font-medium text-ink-soft">{u.title}</p>
              <ol>
                {u.lessons.map((l) => {
                  const cur = l.id === lesson.id;
                  return (
                    <li key={l.id}>
                      <Link
                        href={lessonHref(l.id)}
                        aria-current={cur ? 'page' : undefined}
                        className={`flex items-start gap-2 rounded-md px-2 py-1.5 text-body-sm leading-5 transition-colors ${cur ? 'bg-brand-soft font-medium text-brand' : 'text-ink hover:bg-paper'}`}
                      >
                        <DoneMark done={done.has(l.id)} current={cur} />
                        <span className="min-w-0 pt-0.5">{l.title}</span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}
        </aside>

        <article className="card min-w-0 p-5 sm:p-8">
          <GlossScope lessonId={lesson.id}>
          <div className="mx-auto max-w-[40rem]">
            <p className="text-caption tracking-wide text-ink-mute">
              {track.levels.length > 1 ? `第 ${level.no} 級 · 單元 ${level.no}-${unitIdx + 1} · ` : ''}第 {posInUnit + 1}／{unit.lessons.length} 課 · 約 {lesson.minutes} 分鐘
              {isDone && <span className="ml-2 font-medium text-brand">已學過 ✓</span>}
            </p>
            <h1 className="mt-1.5 text-[1.6rem] font-bold leading-tight sm:text-h1">{lesson.title}</h1>

            {/* 一句話說明：完全沒接觸過的人，先看這一句 */}
            <p className="mt-4 border-l-4 border-brand pl-4 text-lg font-medium leading-8 text-ink">
              <G id="plain">{lesson.plain}</G>
            </p>

            {/* 在網站哪裡看 */}
            {lesson.where && lesson.where.length > 0 && (
              <div className="mt-5 rounded-lg border border-line bg-sunken px-4 py-3">
                <p className="text-body-sm font-bold text-ink-soft">在網站哪裡看</p>
                <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-body leading-7 text-ink marker:text-ink-mute">
                  {lesson.where.map((w, i) => (
                    <li key={i}>
                      <G id={`w${i}`}>{w}</G>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {withExtras(lesson.id, lesson.sections).map((s, i) => (
              <Section key={`${s.h}-${i}`} s={s} k={`s${i}`} />
            ))}

            {/* 動作列 */}
            <div className="mt-8 flex flex-wrap items-center gap-2">
              {lesson.link && (
                <Link href={lesson.link.href} className="btn-primary">
                  {lesson.link.label} →
                </Link>
              )}
              <button type="button" onClick={() => toggle(lesson.id)} aria-pressed={isDone} className="btn-secondary">
                {isDone ? '已學過 ✓（點一下取消）' : '標記為已學過'}
              </button>
            </div>

            {isLastInUnit && <Quiz title={unit.title} items={unit.quiz} />}

            {/* 上一課／下一課 */}
            <nav className="mt-8 grid gap-2 border-t border-line-soft pt-5 sm:grid-cols-2" aria-label="上一課與下一課">
              {prev ? (
                <Link href={lessonHref(prev.lesson.id)} className="rounded-lg border border-line px-4 py-3 transition-colors hover:border-brand hover:bg-paper">
                  <span className="block text-caption text-ink-mute">← 上一課</span>
                  <span className="block font-medium leading-6 text-ink">{prev.lesson.title}</span>
                </Link>
              ) : (
                <span className="hidden sm:block" />
              )}
              {next ? (
                <Link href={lessonHref(next.lesson.id)} onClick={() => mark(lesson.id)} className="rounded-lg border border-brand/40 bg-brand-soft/50 px-4 py-3 transition-colors hover:border-brand sm:text-right">
                  <span className="block text-caption text-brand">完成本課，下一課 →</span>
                  <span className="block font-medium leading-6 text-ink">{next.lesson.title}</span>
                  {next.unit.id !== unit.id && <span className="block text-caption text-ink-mute">進入新單元：{next.unit.title}</span>}
                </Link>
              ) : (
                <Link href={trackHref(otherTrack.id)} onClick={() => mark(lesson.id)} className="rounded-lg border border-brand/40 bg-brand-soft/50 px-4 py-3 transition-colors hover:border-brand sm:text-right">
                  <span className="block text-caption text-brand">{track.title}的最後一課，完成 →</span>
                  <span className="block font-medium leading-6 text-ink">前往「{otherTrack.title}」</span>
                </Link>
              )}
            </nav>

            <p className="mt-6 border-t border-line-soft pt-3 text-caption leading-5 text-ink-mute">
              {hasExample ? `${EXAMPLE_NOTE}` : ''}
              {lesson.source}
            </p>
          </div>
          </GlossScope>
        </article>
      </div>
    </div>
  );
}

/** 把 extras.ts 裡這一課的圖解、互動與真實案例插進段落中 */
function withExtras(id: string, sections: LessonSection[]): LessonSection[] {
  const ex = EXTRAS[id];
  if (!ex) return sections;
  const out = [...sections];
  const early = ex.filter((e) => e.at === 'early').map((e) => ({ h: e.h, widget: e.w }));
  const late = ex.filter((e) => e.at !== 'early').map((e) => ({ h: e.h, widget: e.w }));
  out.splice(Math.min(1, out.length), 0, ...early);
  const warnIdx = out.findIndex((s) => s.h === '要注意');
  out.splice(warnIdx >= 0 ? warnIdx : out.length, 0, ...late);
  return out;
}

function Section({ s, k }: { s: LessonSection; k: string }) {
  // 只有「要注意」一個框的段落：直接顯示提醒框，不重複標題
  const onlyWarn = s.warn && !s.p && !s.ul && !s.ex && !s.tip && !s.widget;
  if (onlyWarn) return <Warn title={s.h === '要注意' ? '要注意' : s.h} text={s.warn!} k={k} />;
  const exTitle = s.h.startsWith('舉例') ? null : '舉例';
  return (
    <section className="mt-7">
      <h2 className="text-h2 text-ink">{s.h}</h2>
      {s.p?.map((t, i) => (
        <p key={i} className="mt-2.5 text-body leading-8 text-ink">
          <G id={`${k}p${i}`}>{t}</G>
        </p>
      ))}
      {s.ul && (
        <ul className="mt-2.5 list-disc space-y-2 pl-5 text-body leading-7 text-ink marker:text-ink-mute">
          {s.ul.map((t, i) => (
            <li key={i}>
              <G id={`${k}u${i}`}>{t}</G>
            </li>
          ))}
        </ul>
      )}
      {s.ex && s.ex.length > 0 && (
        <div className="mt-3 rounded-lg border border-dashed border-line-strong bg-paper px-4 py-3">
          {exTitle && <p className="mb-1 inline-block rounded-sm bg-surface px-1.5 text-caption font-bold tracking-wide text-ink-soft">{exTitle}</p>}
          <div className="space-y-1.5 text-body leading-7 text-ink">
            {s.ex.map((t, i) => (
              <p key={i}>
                <G id={`${k}e${i}`}>{t}</G>
              </p>
            ))}
          </div>
        </div>
      )}
      {s.widget && <LessonWidget id={s.widget} />}
      {s.tip && (
        <p className="alert-info mt-3">
          <G id={`${k}t`}>{s.tip}</G>
        </p>
      )}
      {s.warn && <Warn title="要注意" text={s.warn} k={k} />}
    </section>
  );
}

function Warn({ title, text, k }: { title: string; text: string; k: string }) {
  return (
    <div className="alert-warn mt-6 !py-3">
      <p className="font-bold text-warn">{title}</p>
      <p className="mt-1 text-body-sm leading-7">
        <G id={`${k}w`}>{text}</G>
      </p>
    </div>
  );
}

function Quiz({ title, items }: { title: string; items: QuizItem[] }) {
  return (
    <section className="mt-8 rounded-lg border border-brand/30 bg-brand-soft/40 p-4 sm:p-5" aria-labelledby="quiz-h">
      <h2 id="quiz-h" className="text-h2 text-ink">
        自我檢查：{title}
      </h2>
      <p className="mt-1 text-body-sm text-ink-soft">這個單元學完了。先自己想一想，再點「看答案」。</p>
      <ol className="mt-3 space-y-2.5">
        {items.map((q, i) => (
          <li key={i} className="rounded-md border border-line-soft bg-surface px-4 py-3">
            <p className="font-medium leading-7 text-ink">
              {i + 1}. {q.q}
            </p>
            <details className="mt-1">
              <summary className="inline-flex min-h-9 cursor-pointer select-none items-center text-body-sm font-medium text-brand">看答案</summary>
              <p className="mt-1 border-l-2 border-brand/50 pl-3 text-body leading-7 text-ink">{q.a}</p>
            </details>
          </li>
        ))}
      </ol>
    </section>
  );
}
