'use client';

import { useEffect } from 'react';

/**
 * 防止網頁被隨意放大:擋掉 Ctrl+滾輪、Ctrl +/−/0 快捷鍵,以及 iOS Safari 的雙指縮放手勢。
 * (手機瀏覽器另外由 viewport 設定禁止縮放。)看不清楚字時請用右上角的「文字大小」調整。
 * 圖表本身的滾輪縮放(不按 Ctrl)不受影響。瀏覽器選單裡的縮放設定無法完全擋住。
 */
export function ZoomGuard() {
  useEffect(() => {
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey) e.preventDefault();
    };
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && ['+', '-', '=', '_', '0'].includes(e.key)) e.preventDefault();
    };
    const gesture = (e: Event) => e.preventDefault();

    window.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('keydown', key);
    for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, gesture);
    return () => {
      window.removeEventListener('wheel', wheel);
      window.removeEventListener('keydown', key);
      for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.removeEventListener(t, gesture);
    };
  }, []);
  return null;
}
