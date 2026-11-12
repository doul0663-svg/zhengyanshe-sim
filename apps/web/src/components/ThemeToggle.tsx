'use client';

import { setMode, useMode, useTheme, type ThemeMode } from '@/lib/theme';

const MODES: { key: ThemeMode; label: string }[] = [
  { key: 'auto', label: '跟隨系統' },
  { key: 'light', label: '淺色' },
  { key: 'dark', label: '深夜' },
];

/** 電腦版頁首的小按鈕:淺色與深夜之間切換 */
export function ThemeButton() {
  const theme = useTheme();
  const dark = theme === 'dark';
  return (
    <button
      type="button"
      onClick={() => setMode(dark ? 'light' : 'dark')}
      className="btn-ghost !min-h-10 gap-1.5 whitespace-nowrap"
      aria-label={dark ? '切換成淺色模式' : '切換成深夜模式'}
      title={dark ? '切換成淺色模式' : '切換成深夜模式'}
    >
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {dark ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </>
        ) : (
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        )}
      </svg>
      <span className="text-body-sm">{dark ? "淺色" : "深夜"}</span>
    </button>
  );
}

/** 手機「更多」面板裡的三選一:跟隨系統／淺色／深夜 */
export function ThemeSegmented() {
  const mode = useMode();
  return (
    <div className="segmented" role="radiogroup" aria-label="外觀模式">
      {MODES.map((m) => (
        <button key={m.key} role="radio" aria-checked={mode === m.key} aria-selected={mode === m.key} onClick={() => setMode(m.key)} className="whitespace-nowrap px-3">
          {m.label}
        </button>
      ))}
    </div>
  );
}
