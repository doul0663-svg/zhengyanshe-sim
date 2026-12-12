'use client';

import { useEffect, useState } from 'react';

/** 文字大小的級距(相對於 100%) */
const LEVELS = [0.875, 1, 1.125, 1.25, 1.5];
const KEY = 'zys-text-scale-v2'; // 2026-12-12 起預設改回 100%(自己選過的照舊)
const DEFAULT_SCALE = 1;

function apply(scale: number) {
  document.documentElement.style.setProperty('--text-scale', String(scale));
}

/**
 * 文字大小調整。網頁本身禁止被隨意縮放(避免誤觸放大破壞版面),看不清楚字時用這裡調整。
 * 設定記在這台裝置的瀏覽器裡(localStorage);讀寫失敗(如無痕模式)時照常運作,只是不會記住。
 */
export function TextSizeControl() {
  const [scale, setScale] = useState(DEFAULT_SCALE);

  useEffect(() => {
    try {
      const s = Number(localStorage.getItem(KEY));
      if (LEVELS.includes(s)) setScale(s);
    } catch {
      /* 無痕模式等情況:使用預設 */
    }
  }, []);

  function change(next: number) {
    setScale(next);
    apply(next);
    try {
      localStorage.setItem(KEY, String(next));
    } catch {
      /* 不影響使用 */
    }
  }

  const i = LEVELS.indexOf(scale);
  // 手機觸控目標 40px(電腦版維持較小)
  const btn = 'flex h-9 w-9 items-center justify-center rounded-md border border-line-strong bg-surface text-ink-soft hover:bg-paper disabled:cursor-not-allowed disabled:opacity-40 md:h-8 md:w-8';
  return (
    <div className="flex items-center gap-1" role="group" aria-label="文字大小">
      <button className={`${btn} text-xs`} onClick={() => change(LEVELS[i - 1]!)} disabled={i <= 0} aria-label="縮小文字" title="縮小文字">
        A
      </button>
      <span className="num hidden w-10 text-center text-xs text-ink-mute lg:block" aria-live="polite">
        {Math.round(scale * 100)}%
      </span>
      <button className={`${btn} text-base font-bold`} onClick={() => change(LEVELS[i + 1]!)} disabled={i >= LEVELS.length - 1} aria-label="放大文字" title="放大文字">
        A
      </button>
    </div>
  );
}
