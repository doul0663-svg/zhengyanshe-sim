'use client';

import { useEffect, useState, type ReactNode } from 'react';

/**
 * 圖表外框:右上角有「全螢幕」按鈕,點開後圖表鋪滿整個畫面(按 Esc 或「離開」回到原位)。
 * 用自己的覆蓋層而不是瀏覽器的 Fullscreen API,因為 iPhone 的 Safari 不支援對一般元素使用後者。
 * 切換時圖表本身不會重建(只是容器變大,圖表會自動縮放),所以縮放與拖曳位置會保留。
 */
export function ChartFrame({ title, children }: { title: string; children: (full: boolean) => ReactNode }) {
  const [full, setFull] = useState(false);

  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFull(false);
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; // 全螢幕時鎖住背後頁面的捲動
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [full]);

  return (
    <div role="group" aria-label={title} className={full ? 'fixed inset-0 z-[60] flex flex-col bg-surface' : 'relative'}>
      {full ? (
        <div className="flex shrink-0 items-center justify-between border-b border-line px-4 py-2.5">
          <span className="font-bold">{title}</span>
          <button onClick={() => setFull(false)} className="rounded-md border border-line px-3 py-1 text-sm hover:bg-paper" aria-label="離開全螢幕">
            ✕ 離開全螢幕
          </button>
        </div>
      ) : (
        <button
          onClick={() => setFull(true)}
          className="absolute right-2 top-2 z-10 rounded-md border border-line bg-surface/90 px-2 py-1 text-xs text-ink-soft shadow-sm hover:bg-paper"
          aria-label="全螢幕觀看"
        >
          ⛶ 全螢幕
        </button>
      )}
      <div className={full ? 'min-h-0 flex-1 overflow-auto' : ''}>{children(full)}</div>
    </div>
  );
}
