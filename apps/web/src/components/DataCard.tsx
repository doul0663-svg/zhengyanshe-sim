'use client';

import { useCallback, useEffect, useState } from 'react';
import { fmtYmd } from '@/lib/format';
import { fmtUpdated } from '@/lib/useFreshness';

/** 折疊狀態記在這台裝置的瀏覽器裡(讀寫失敗時照常運作,只是不會記住) */
const KEY = (id: string) => `zys-fold:${id}`;
export const FOLD_ALL_EVENT = 'zys-fold-all';
export const FOLD_OPEN_EVENT = 'zys-fold-open';

/**
 * 一份數據一張卡:標題、資料日期、最後更新時間、內容(數字 + 圖);說明與資料來源收在「說明」裡,點開才看。
 * 傳入 expectedDate(現在應該已有的最新交易日),資料日比它舊時會顯示「資料停在 M/D,尚未更新」。
 * updatedAt 沒有值(資料庫函式尚未建立)時只顯示資料日。
 *
 * 可折疊:給 fold(預設狀態)與 foldId 時,標題列變成按鈕。收合時只看到「標題、資料日、summary(最新數字與漲跌)」,
 * 內容(圖表)到展開才建立;展開過的卡下次進來維持展開。總經頁的「全部展開／全部收合」與上方的跳轉標籤也是透過事件控制這些卡。
 */
export function DataCard({
  title,
  dataDate,
  updatedAt,
  expectedDate,
  source,
  note,
  fold,
  foldId,
  summary,
  children,
}: {
  title: string;
  /** 資料所屬日期(例如最新交易日) */
  dataDate?: string | null;
  /** 最後一次成功更新的時間(ISO) */
  updatedAt?: string | null;
  /** 現在應該已經有的最新交易日(YYYY-MM-DD) */
  expectedDate?: string;
  source?: string;
  note?: string;
  /** 有給才可折疊;值是第一次進來時的預設狀態 */
  fold?: 'open' | 'closed';
  /** 記住展開狀態、跳轉標籤與錨點用的代號(可折疊時必填) */
  foldId?: string;
  /** 收合時顯示在標題列右側的最新數字(一行) */
  summary?: React.ReactNode;
  children: React.ReactNode;
}) {
  const updated = fmtUpdated(updatedAt);
  const stale = !!dataDate && !!expectedDate && dataDate < expectedDate;
  const md = (d: string) => fmtYmd(d);
  const foldable = !!fold && !!foldId;
  const [open, setOpen] = useState(fold !== 'closed');

  const save = useCallback(
    (v: boolean) => {
      if (!foldId) return;
      try {
        localStorage.setItem(KEY(foldId), v ? '1' : '0');
      } catch {
        /* 不影響使用 */
      }
    },
    [foldId],
  );

  // 讀回上次的展開狀態;並接受「全部展開／全部收合」與「跳到某一張」的事件
  useEffect(() => {
    if (!foldable || !foldId) return;
    try {
      const s = localStorage.getItem(KEY(foldId));
      if (s === '1' || s === '0') setOpen(s === '1');
    } catch {
      /* 用預設 */
    }
    const onAll = (e: Event) => {
      const v = (e as CustomEvent<boolean>).detail;
      setOpen(v);
      save(v);
    };
    const onOpen = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== foldId) return;
      setOpen(true);
      save(true);
      setTimeout(() => document.getElementById(foldId)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
    };
    window.addEventListener(FOLD_ALL_EVENT, onAll);
    window.addEventListener(FOLD_OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener(FOLD_ALL_EVENT, onAll);
      window.removeEventListener(FOLD_OPEN_EVENT, onOpen);
    };
  }, [foldable, foldId, save]);

  // 對使用者有意義的是「資料日」;「更新於」平常收進說明裡,只有資料過期時才在卡片上顯示
  const meta = (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-ink-mute">
      {dataDate ? <span className="whitespace-nowrap">資料日 {fmtYmd(dataDate)}</span> : <span>尚無資料</span>}
      {stale && <span className="chip-warn">尚未更新：停在 {md(dataDate!)}</span>}
      {stale && updated && <span className="whitespace-nowrap">更新於 {updated}</span>}
      {stale && <span className="text-ink-mute">可向幹部反應</span>}
    </p>
  );
  const hasFooter = !!(source || note || updated);
  const footer = hasFooter && (
    <details className="mt-3 text-xs text-ink-mute">
      <summary className="cursor-pointer select-none">說明與來源</summary>
      <p className="prose-cap mt-1">
        {note}
        {note && source ? ' ' : ''}
        {source && <span>資料來源：{source}</span>}
        {updated && <span className="block">最後更新於 {updated}</span>}
      </p>
    </details>
  );
  // 標題固定一行(太長以 … 結尾,滑過可看完整標題),同排兩張卡的高度才一致
  const heading = (
    <h3 className="truncate text-h3 font-bold" title={title}>
      {title}
    </h3>
  );

  if (!foldable) {
    return (
      // data-card="static":放在 CardGrid 裡時,同排兩張卡等高,說明貼齊底部(見 globals.css 的 .card-grid)
      <section data-card="static" className="card p-4">
        <div className="mb-3 min-w-0">
          {heading}
          {meta}
        </div>
        <div className="min-w-0">{children}</div>
        <div>{footer}</div>
      </section>
    );
  }

  return (
    <section id={foldId} data-fold="1" className="card scroll-mt-20">
      <button
        type="button"
        onClick={() => {
          setOpen(!open);
          save(!open);
        }}
        aria-expanded={open}
        aria-controls={`${foldId}-body`}
        className="grid w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 rounded-lg p-4 text-left"
      >
        {/* 上:標題一行;下:左邊資料日、右邊最新數字(收合時) */}
        <span className="min-w-0">
          {heading}
          {meta}
        </span>
        <span className="text-right text-body-sm leading-5 text-ink-soft">{!open && summary}</span>
        <span className="flex items-center">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`text-ink-mute transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      </button>
      {open && (
        <div id={`${foldId}-body`} className="px-4 pb-4">
          {children}
          {footer}
        </div>
      )}
    </section>
  );
}
