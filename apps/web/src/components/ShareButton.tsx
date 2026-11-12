'use client';

import { useEffect, useRef, useState } from 'react';

interface Props {
  code: string;
  name: string;
  price: number | null;
  pct: number | null;
}

/**
 * 分享按鈕:把這檔股票的連結(可加上股價摘要與自己的一句話)傳給朋友。
 * 手機會叫出系統的分享選單(LINE、訊息、Instagram 等裝置上有的 APP 都在裡面);電腦沒有系統選單時,提供 LINE、電子郵件與複製。
 * 對方點開連結後需登入會員才看得到內容,所以文字裡有提醒。
 */
export function ShareButton({ code, name, price, pct }: Props) {
  const [open, setOpen] = useState(false);
  const [withQuote, setWithQuote] = useState(true);
  const [note, setNote] = useState('');
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const url = typeof window === 'undefined' ? '' : `${window.location.origin}/stock/${code}`;
  const quote =
    withQuote && price !== null
      ? `${name}（${code}）最新 ${price.toLocaleString('zh-TW', { maximumFractionDigits: 2 })}${pct !== null ? `，${pct > 0 ? '+' : ''}${pct.toFixed(2)}%` : ''}`
      : `${name}（${code}）`;
  const text = [note.trim(), `K 線氣象台：${quote}`, '（需登入會員才能開啟）'].filter(Boolean).join('\n');
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('請按 Ctrl+C 複製', `${text}\n${url}`);
    }
  };
  const nativeShare = async () => {
    try {
      await navigator.share({ title: `${name} ${code}`, text, url });
    } catch {
      /* 使用者取消分享 */
    }
  };

  return (
    <div ref={box} className="relative inline-block align-middle">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        title="分享給朋友"
        aria-label="分享給朋友"
        className="ml-2 rounded-md border border-line px-2.5 py-1 align-middle text-sm font-normal text-ink-soft hover:border-brand hover:text-brand"
      >
        分享
      </button>
      {open && (
        <div role="dialog" aria-label="分享" className="fixed inset-x-4 top-24 z-50 mx-auto max-h-[80vh] max-w-sm space-y-3 overflow-y-auto rounded-lg border border-line bg-surface p-4 text-body font-normal leading-6 text-ink shadow-lg">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={withQuote} onChange={(e) => setWithQuote(e.target.checked)} />
            附上目前股價與漲跌幅
          </label>
          <input value={note} onChange={(e) => setNote(e.target.value.slice(0, 80))} placeholder="想對朋友說的話（選填）" className="w-full rounded-md border border-line px-3 py-2 text-sm" />
          <pre className="whitespace-pre-wrap rounded-md bg-paper px-3 py-2 text-body-sm leading-5 text-ink-soft">{`${text}\n${url}`}</pre>
          <div className="flex flex-wrap gap-2">
            {canNativeShare && (
              <button onClick={nativeShare} className="btn-primary">
                選擇 APP 分享
              </button>
            )}
            <a href={`https://line.me/R/msg/text/?${encodeURIComponent(`${text}\n${url}`)}`} target="_blank" rel="noopener noreferrer" className="rounded-md border border-line px-3 py-2 text-sm hover:border-brand hover:text-brand">
              LINE
            </a>
            <a href={`mailto:?subject=${encodeURIComponent(`${name} ${code}`)}&body=${encodeURIComponent(`${text}\n${url}`)}`} className="rounded-md border border-line px-3 py-2 text-sm hover:border-brand hover:text-brand">
              電子郵件
            </a>
            <button onClick={copy} className="rounded-md border border-line px-3 py-2 text-sm hover:border-brand hover:text-brand">
              {copied ? '已複製' : '複製連結'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
