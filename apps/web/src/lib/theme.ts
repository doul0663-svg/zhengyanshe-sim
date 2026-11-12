'use client';

import { useSyncExternalStore } from 'react';

/** 外觀模式:淺色(預設)、深夜、跟隨系統。記在這台裝置的瀏覽器(localStorage);讀寫失敗時照常運作,只是不會記住。 */
export type ThemeMode = 'light' | 'dark' | 'auto';
const KEY = 'zys-theme';
const EVENT = 'zys-theme';

export function getMode(): ThemeMode {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'dark' || v === 'light' || v === 'auto' ? v : 'light';
  } catch {
    return 'light';
  }
}

const systemDark = () => typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
export const effectiveTheme = (m: ThemeMode = getMode()): 'light' | 'dark' => (m === 'auto' ? (systemDark() ? 'dark' : 'light') : m);

/** 目前畫面實際是不是深夜模式(圖表等需要在 JS 裡決定顏色的地方用) */
export const isDark = () => typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark';

export function applyTheme() {
  document.documentElement.dataset.theme = effectiveTheme();
}

export function setMode(m: ThemeMode) {
  try {
    localStorage.setItem(KEY, m);
  } catch {
    /* 不影響使用 */
  }
  applyTheme();
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
  const onSystem = () => {
    if (getMode() === 'auto') {
      applyTheme();
      cb();
    }
  };
  window.addEventListener(EVENT, cb);
  mq?.addEventListener('change', onSystem);
  return () => {
    window.removeEventListener(EVENT, cb);
    mq?.removeEventListener('change', onSystem);
  };
}

/** 目前實際套用的主題('light' 或 'dark');切換時元件會重新繪製 */
export function useTheme(): 'light' | 'dark' {
  return useSyncExternalStore(subscribe, () => (isDark() ? 'dark' : 'light'), () => 'light');
}

/** 使用者選的模式(包含「跟隨系統」) */
export function useMode(): ThemeMode {
  return useSyncExternalStore(subscribe, getMode, () => 'light');
}
