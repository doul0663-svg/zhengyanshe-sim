'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { Level, TrackId, Unit } from '@/lib/lessons-types';
import { TRACKS, TRACK_LESSONS, countDone, lessonHref, levelLessons, trackHref } from './data';
import { DoneMark, ProgressBar } from './ui';

const SHORT_DESC: Record<TrackId, string> = {
  app: '網站怎麼用、資料在哪裡',
  pro: '從零開始，由淺入深 10 級',
};

/** 一條路線的目錄：路線切換、進度、「繼續學習」，以及 級 → 單元 → 課 的路徑 */
export function TrackOverview({ trackId, done, ready }: { trackId: TrackId; done: Set<string>; ready: boolean }) {
  const track = TRACKS.find((t) => t.id === trackId)!;
  const all = TRACK_LESSONS[trackId];
  const doneCount = all.filter((e) => done.has(e.lesson.id)).length;
  const nextUp = all.find((e) => !done.has(e.lesson.id));

  // 展開的級：預設展開「下一課所在的級」；網址帶 #單元 時展開那一級並捲過去
  const [open, setOpen] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!ready) return;
    const hash = decodeURIComponent(window.location.hash.slice(1));
    const target = track.levels.find((lv) => lv.units.some((u) => u.id === hash));
    const first = target ?? nextUp?.level ?? track.levels[0]!;
    setOpen(new Set(track.levels.length === 1 ? [track.levels[0]!.id] : [first.id]));
    if (target) setTimeout(() => document.getElementById(hash)?.scrollIntoView({ block: 'start' }), 60);
    // 只在換路線或讀完進度時重算，之後由使用者自己展開收合
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trackId, ready]);
  const flip = (id: string) =>
    setOpen((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <h1 className="text-h1">學習</h1>
        <p className="max-w-[42rem] text-body text-ink-soft">兩條路線：先用「APP 教學」認識網站，再從「股票專業教學」第 1 級開始，一步一步學；想看影片，可以到「推薦影片頻道」。</p>
      </header>

      {/* 路線切換：兩張卡片，各自顯示進度 */}
      <nav className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3" aria-label="學習路線">
        {TRACKS.map((t) => {
          const list = TRACK_LESSONS[t.id];
          const n = list.filter((e) => done.has(e.lesson.id)).length;
          const on = t.id === trackId;
          return (
            <Link
              key={t.id}
              href={trackHref(t.id)}
              replace
              scroll={false}
              aria-current={on ? 'page' : undefined}
              className={`card flex flex-col gap-1 p-3 transition-colors sm:p-4 ${on ? '!border-brand bg-brand-soft/60 ring-1 ring-brand' : 'hover:border-line-strong hover:bg-paper'}`}
            >
              <span className={`font-serif text-base font-bold sm:text-lg ${on ? 'text-brand' : 'text-ink'}`}>{t.title}</span>
              <span className="text-caption text-ink-mute sm:text-body-sm">{SHORT_DESC[t.id]}</span>
              <span className="mt-1.5 block">
                <ProgressBar value={n} total={list.length} />
              </span>
              <span className="num text-caption text-ink-mute">
                已學 {n}／{list.length} 課
              </span>
            </Link>
          );
        })}
        {/* 第三張：推薦影片頻道（轉運站，點進去是外部頻道的連結與簡介） */}
        <Link href="/learn/channels" className="card col-span-2 flex flex-col gap-1 p-3 transition-colors hover:border-line-strong hover:bg-paper sm:col-span-1 sm:p-4">
          <span className="font-serif text-base font-bold text-ink sm:text-lg">推薦影片頻道 →</span>
          <span className="text-caption text-ink-mute sm:text-body-sm">技術分析、總經、估值、長期投資的優質 YouTube 頻道，點進去看連結與簡介</span>
          <span className="num mt-auto pt-1.5 text-caption text-ink-mute">5 類・15 個頻道</span>
        </Link>
      </nav>

      {/* 路線說明與「繼續學習」 */}
      <section className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="min-w-0">
          <h2 className="text-h2">{track.title}</h2>
          <p className="mt-1 max-w-[44rem] text-body-sm leading-6 text-ink-soft">{track.desc}</p>
        </div>
        {nextUp ? (
          <Link href={lessonHref(nextUp.lesson.id)} className="btn-primary shrink-0 self-start sm:self-center">
            {doneCount === 0 ? '從第一課開始' : '繼續學習'}：{nextUp.lesson.title} →
          </Link>
        ) : (
          <p className="alert-ok shrink-0">這條路線全部學完了，可以回頭複習各單元的自我檢查。</p>
        )}
      </section>

      {/* 級 → 單元 → 課 */}
      <ol className="space-y-3" aria-label={`${track.title}課程`}>
        {track.levels.map((level) => (
          <LevelBlock key={level.id} level={level} done={done} open={open.has(level.id)} onFlip={() => flip(level.id)} single={track.levels.length === 1} />
        ))}
      </ol>

      <p className="text-caption leading-5 text-ink-mute">學習進度只記在這台裝置的瀏覽器裡；換手機或清除瀏覽資料後會重新計算。所有課程內容皆為一般知識說明，不構成投資建議。</p>
    </div>
  );
}

function LevelBlock({ level, done, open, onFlip, single }: { level: Level; done: Set<string>; open: boolean; onFlip: () => void; single: boolean }) {
  const lessons = levelLessons(level);
  const n = countDone(lessons, done);
  const complete = n === lessons.length;
  const bodyId = `lv-${level.id}`;
  const head = (
    <>
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 font-serif text-lg font-bold ${complete ? 'border-brand bg-brand text-white' : 'border-brand text-brand'}`}
          aria-hidden="true"
        >
          {complete ? '✓' : level.no}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-caption text-ink-mute">
            第 {level.no} 級 · {level.units.length} 個單元 · {lessons.length} 課
          </span>
          <span className="block font-serif text-lg font-bold leading-snug text-ink">{level.title}</span>
          <span className="mt-0.5 block text-body-sm leading-6 text-ink-soft">{level.desc}</span>
          <span className="mt-2 flex items-center gap-2">
            <span className="w-full max-w-[14rem]">
              <ProgressBar value={n} total={lessons.length} />
            </span>
            <span className="num shrink-0 text-caption text-ink-mute">
              {n}／{lessons.length}
            </span>
          </span>
        </span>
        {!single && (
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`mt-2.5 shrink-0 text-ink-mute transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true">
            <path d="m6 9 6 6 6-6" />
          </svg>
        )}
    </>
  );
  return (
    <li className="card overflow-hidden">
      {single ? (
        <div className="flex items-start gap-3 p-4 sm:gap-4 sm:p-5">{head}</div>
      ) : (
        <button type="button" onClick={onFlip} aria-expanded={open} aria-controls={bodyId} className="flex w-full items-start gap-3 p-4 text-left transition-colors hover:bg-paper/60 sm:gap-4 sm:p-5">
          {head}
        </button>
      )}
      {open && (
        <div id={bodyId} className="grid gap-3 border-t border-line-soft bg-paper/40 p-3 sm:p-4 lg:grid-cols-2">
          {level.units.map((u, i) => (
            <UnitBlock key={u.id} unit={u} no={`${level.no}-${i + 1}`} done={done} />
          ))}
        </div>
      )}
    </li>
  );
}

function UnitBlock({ unit, no, done }: { unit: Unit; no: string; done: Set<string> }) {
  const n = countDone(unit.lessons, done);
  return (
    <section id={unit.id} className="scroll-mt-20 rounded-lg border border-line bg-surface" aria-labelledby={`${unit.id}-h`}>
      <div className="px-4 pb-2 pt-3">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-caption text-ink-mute">單元 {no}</p>
          <p className="num text-caption text-ink-mute">
            {n}／{unit.lessons.length}
          </p>
        </div>
        <h3 id={`${unit.id}-h`} className="text-h3 text-ink">
          {unit.title}
        </h3>
        <p className="mt-0.5 text-body-sm leading-6 text-ink-mute">{unit.goal}</p>
      </div>
      <ol className="divide-y divide-line-soft border-t border-line-soft">
        {unit.lessons.map((l) => (
          <li key={l.id}>
            <Link href={lessonHref(l.id)} className="flex min-h-12 items-start gap-3 px-4 py-2.5 transition-colors hover:bg-paper">
              <DoneMark done={done.has(l.id)} />
              <span className="min-w-0 flex-1">
                <span className="block font-medium leading-6 text-ink">{l.title}</span>
                <span className="block text-body-sm leading-5 text-ink-mute">{l.summary}</span>
              </span>
              <span className="num mt-0.5 shrink-0 whitespace-nowrap rounded-full border border-line px-2 text-caption text-ink-mute">{l.minutes} 分</span>
            </Link>
          </li>
        ))}
      </ol>
      <p className="border-t border-line-soft px-4 py-2 text-caption text-ink-mute">單元最後一課附「自我檢查」{unit.quiz.length} 題</p>
    </section>
  );
}
