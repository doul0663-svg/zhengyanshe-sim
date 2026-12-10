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
    <div role="group" aria-label={title} data-chart-full={full ? '1' : undefined} className={full ? 'fixed inset-0 z-[60] flex flex-col bg-paper' : 'relative'}>
      {full ? (
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-4 py-2.5" style={{ paddingTop: 'max(0.625rem, env(safe-area-inset-top))' }}>
          <span className="min-w-0">
            <span className="block truncate font-bold">{title}</span>
            {/* 手機直放時提示：橫放可以看到更多 K 棒 */}
            <span className="hidden text-caption text-ink-mute max-sm:portrait:block">把手機橫放，可以看到更多天數</span>
          </span>
          <button onClick={() => setFull(false)} className="min-h-9 shrink-0 rounded-md border border-line px-3 py-1 text-sm hover:bg-paper" aria-label="離開全螢幕">
            ✕ 離開全螢幕
          </button>
        </div>
      ) : (
        <button
          onClick={() => setFull(true)}
          className="absolute right-2 top-2 z-10 min-h-9 rounded-md border border-line bg-surface/90 px-2.5 py-1 text-xs text-ink-soft shadow-sm hover:bg-paper"
          aria-label="全螢幕觀看"
        >
          ⛶ 全螢幕
        </button>
      )}
      {/* 全螢幕:四周留一點邊,圖表卡片完整置中;只允許上下捲動,左右不會被拖歪 */}
      <div className={full ? 'min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain p-2 sm:p-4' : ''} style={full ? { paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' } : undefined}>
        <div className={full ? 'w-full' : ''}>{children(full)}</div>
      </div>
    </div>
  );
}
