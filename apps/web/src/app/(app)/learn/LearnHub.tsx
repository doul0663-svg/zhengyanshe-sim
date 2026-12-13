'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { TRACKS, TRACK_LESSONS, readLastTrack, trackHref } from './data';
import { ProgressBar } from './ui';

/** 學習首頁：兩個欄位，「課程教學」（系統教學＋股票專業教學）與「影片教學」（推薦頻道） */
export function LearnHub({ done }: { done: Set<string> }) {
  const [last, setLast] = useState<'app' | 'pro'>('app');
  useEffect(() => {
    const t = readLastTrack();
    if (t) setLast(t);
  }, []);
  const [seen, setSeen] = useState(0);
  useEffect(() => {
    try {
      setSeen(Object.keys(JSON.parse(localStorage.getItem('zys-channels-seen') || '{}')).length);
    } catch {
      /* 不影響使用 */
    }
  }, []);

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <h1 className="text-h1">學習</h1>
        <p className="max-w-[42rem] text-body text-ink-soft">想從頭打基礎，選「課程教學」；想聽不同老師怎麼講，選「影片教學」。</p>
      </header>

      <div className="grid gap-4 md:grid-cols-2">
        <Link href={trackHref(last)} className="card group flex flex-col gap-3 p-5 transition-colors hover:border-brand sm:p-6">
          <span className="text-4xl" aria-hidden="true">📖</span>
          <span className="font-serif text-xl font-bold text-ink group-hover:text-brand">課程教學 →</span>
          <span className="text-body-sm leading-6 text-ink-soft">本站自己寫的課程，分成「系統教學」（網站怎麼用）和「股票專業教學」（從零開始 10 級），每單元最後有自我檢查。</span>
          <span className="mt-auto space-y-2 pt-2">
            {TRACKS.map((t) => {
              const list = TRACK_LESSONS[t.id];
              const n = list.filter((e) => done.has(e.lesson.id)).length;
              return (
                <span key={t.id} className="block">
                  <span className="flex justify-between text-caption text-ink-mute">
                    <span>{t.title}</span>
                    <span className="num">
                      {n}／{list.length} 課
                    </span>
                  </span>
                  <ProgressBar value={n} total={list.length} />
                </span>
              );
            })}
          </span>
        </Link>

        <Link href="/learn/channels" className="card group flex flex-col gap-3 p-5 transition-colors hover:border-brand sm:p-6">
          <span className="text-4xl" aria-hidden="true">🎬</span>
          <span className="font-serif text-xl font-bold text-ink group-hover:text-brand">影片教學 →</span>
          <span className="text-body-sm leading-6 text-ink-soft">精選觀念清楚、有自己分析邏輯的 YouTube 頻道：財經入門、技術分析、總經、美股、估值、長期投資，點進去看連結與簡介。</span>
          <span className="num mt-auto pt-2 text-caption text-ink-mute">6 類・16 個頻道・你看過 {seen} 個</span>
        </Link>

        <Link href="/learn/practice" className="card group flex items-start gap-4 p-5 transition-colors hover:border-brand sm:p-6">
          <span className="text-3xl" aria-hidden="true">🎯</span>
          <span className="space-y-1">
            <span className="block font-serif text-lg font-bold text-ink group-hover:text-brand">技術分析練習 →</span>
            <span className="block text-body-sm leading-6 text-ink-soft">用真實股票的 K 線出題：找黃金交叉、認 K 線，猜訊號之後的走勢，再看真實結果和全市場統計。</span>
          </span>
        </Link>

        <Link href="/learn/glossary" className="card group flex items-start gap-4 p-5 transition-colors hover:border-brand sm:p-6">
          <span className="text-3xl" aria-hidden="true">📒</span>
          <span className="space-y-1">
            <span className="block font-serif text-lg font-bold text-ink group-hover:text-brand">名詞小字典 →</span>
            <span className="block text-body-sm leading-6 text-ink-soft">殖利率、KD、融資⋯⋯課文裡的專有名詞白話解釋，可以搜尋。看課文時點有虛線的詞也會跳出來。</span>
          </span>
        </Link>
      </div>
    </div>
  );
}
