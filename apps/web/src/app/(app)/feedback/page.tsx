'use client';

import { useCallback, useEffect, useState } from 'react';
import { fmtDateTime } from '@/lib/format';

interface Item {
  id: number;
  category: string;
  message: string;
  page: string | null;
  status: string;
  reply: string | null;
  createdAt: string;
  handledAt: string | null;
  mine: boolean;
  author?: string;
}

const CATEGORY: Record<string, string> = { bug: '功能壞掉或資料有誤', idea: '功能建議', question: '使用上的問題', other: '其他' };
const MAX = 1000;

/** 反應區:會員回報問題、提出建議;管理員在同一頁看到全部意見、標記處理並回覆。 */
export default function FeedbackPage() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [admin, setAdmin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState('question');
  const [message, setMessage] = useState('');
  const [page, setPage] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'new'>('new');
  const [replies, setReplies] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    const r = await fetch('/api/feedback');
    const j = (await r.json().catch(() => ({}))) as { admin?: boolean; items?: Item[]; message?: string };
    if (!r.ok) {
      setError(j.message ?? '讀取失敗，請稍後再試。');
      setItems([]);
      return;
    }
    setAdmin(!!j.admin);
    setItems(j.items ?? []);
  }, []);

  useEffect(() => {
    void load();
    // 從哪一頁點進來,就預設填那一頁,方便我們重現問題
    try {
      const ref = document.referrer ? new URL(document.referrer) : null;
      if (ref && ref.origin === window.location.origin && ref.pathname !== '/feedback') setPage(ref.pathname);
    } catch {
      /* 沒有來源頁就留空 */
    }
  }, [load]);

  const submit = async () => {
    setFormError(null);
    setDone(false);
    setBusy(true);
    const r = await fetch('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ category, message, page }) });
    const j = (await r.json().catch(() => ({}))) as { message?: string };
    setBusy(false);
    if (!r.ok) {
      setFormError(j.message ?? '送出失敗，請稍後再試。');
      return;
    }
    setMessage('');
    setDone(true);
    void load();
  };

  const patch = async (id: number, body: { status?: string; reply?: string }) => {
    const r = await fetch('/api/feedback', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, ...body }) });
    if (r.ok) void load();
  };

  const shown = (items ?? []).filter((i) => (admin && filter === 'new' ? i.status === 'new' : true));
  const newCount = (items ?? []).filter((i) => i.status === 'new').length;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <header className="space-y-1">
        <h1 className="text-3xl font-bold">反應區</h1>
        <p className="text-body leading-7 text-ink-soft">用起來有問題、資料看起來不對、或是想要新功能，都可以寫在這裡。管理員會看到並回覆，你可以回到這一頁查看處理狀態。</p>
      </header>

      <section className="card space-y-4 p-5 sm:p-6">
        <h2 className="text-xl font-bold">送出意見</h2>
        {/* 類型:手機排成兩欄、整齊對齊;選中的用淡藍底加品牌色邊 */}
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap" role="radiogroup" aria-label="意見類型">
          {Object.entries(CATEGORY).map(([k, v]) => (
            <button
              key={k}
              role="radio"
              aria-checked={category === k}
              onClick={() => setCategory(k)}
              className={`flex min-h-14 items-center rounded-md border px-3 py-2 text-left text-body-sm transition-colors ${category === k ? 'border-brand bg-brand-soft font-medium text-brand' : 'border-line-strong bg-surface text-ink-soft hover:border-brand'}`}
            >
              {v}
            </button>
          ))}
        </div>
        <label className="block">
          <span className="label">發生在哪一頁（選填，可以寫股票代號或網址）</span>
          <input value={page} onChange={(e) => setPage(e.target.value.slice(0, 120))} placeholder="例如：/stock/2330 的 AI 分析" className="input mt-1" />
        </label>
        <label className="block">
          <span className="label">想說的話</span>
          <textarea value={message} onChange={(e) => setMessage(e.target.value.slice(0, MAX))} rows={5} placeholder="請寫得越清楚越好，例如：我按了什麼、預期看到什麼、實際看到什麼。" className="input mt-1 leading-7" />
          <span className="text-caption text-ink-mute">{message.length} / {MAX}　請不要寫密碼或其他個人資料。</span>
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <button onClick={submit} disabled={busy || message.trim().length < 5} className="btn-primary">
            {busy ? '送出中…' : '送出'}
          </button>
          {!busy && message.trim().length < 5 && !done && <span className="text-body-sm text-ink-mute">請先寫下內容（至少 5 個字）</span>}
          {done && <span className="chip-down">已收到，謝謝你！</span>}
          {formError && (
            <span role="alert" className="alert-danger">
              {formError}
            </span>
          )}
        </div>
      </section>

      <section className="card space-y-3 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold">{admin ? `所有意見（未處理 ${newCount} 則）` : '我送出的意見'}</h2>
          {admin && (
            <div className="flex gap-2 text-sm">
              {(['new', 'all'] as const).map((f) => (
                <button key={f} onClick={() => setFilter(f)} className={`rounded-md border px-3 py-1 ${filter === f ? 'border-brand bg-brand text-white' : 'border-line text-ink-soft'}`}>
                  {f === 'new' ? '只看未處理' : '全部'}
                </button>
              ))}
            </div>
          )}
        </div>
        {error && <p className="text-body leading-7 text-warn">{error}</p>}
        {items === null ? (
          <div className="h-24 skeleton" />
        ) : shown.length === 0 ? (
          <p className="text-body leading-7 text-ink-soft">{admin ? '目前沒有意見。' : '你還沒有送出過意見。'}</p>
        ) : (
          <ul className="space-y-3">
            {shown.map((i) => (
              <li key={i.id} className="rounded-md border border-line/70 p-4 text-body leading-7">
                <div className="flex flex-wrap items-center gap-2 text-body-sm text-ink-mute">
                  <span className={`rounded px-2 py-0.5 text-sm font-medium ${i.status === 'done' ? 'bg-green-100 text-down' : 'bg-warn-soft text-warn'}`}>{i.status === 'done' ? '已處理' : '已收到'}</span>
                  <span>{CATEGORY[i.category] ?? '其他'}</span>
                  <span className="num">{fmtDateTime(i.createdAt)}</span>
                  {i.page && <span>· {i.page}</span>}
                  {admin && i.author !== undefined && <span>· 送出者：{i.author || '（未知）'}</span>}
                </div>
                <p className="mt-2 whitespace-pre-wrap">{i.message}</p>
                {i.reply && (
                  <p className="mt-2 whitespace-pre-wrap rounded-md bg-paper px-3 py-2 text-ink-soft">
                    <b className="text-ink">管理員回覆：</b>
                    {i.reply}
                  </p>
                )}
                {admin && (
                  <div className="mt-3 space-y-2">
                    <textarea value={replies[i.id] ?? i.reply ?? ''} onChange={(e) => setReplies((r) => ({ ...r, [i.id]: e.target.value }))} rows={2} placeholder="回覆（選填，送出者會在自己的反應區看到）" className="w-full rounded-md border border-line px-3 py-2 text-sm" />
                    <div className="flex flex-wrap gap-2 text-sm">
                      <button onClick={() => patch(i.id, { reply: replies[i.id] ?? i.reply ?? '', status: 'done' })} className="btn-primary">
                        回覆並標為已處理
                      </button>
                      <button onClick={() => patch(i.id, { reply: replies[i.id] ?? i.reply ?? '' })} className="rounded-md border border-line px-3 py-1.5 hover:border-brand">
                        只存回覆
                      </button>
                      {i.status === 'done' && (
                        <button onClick={() => patch(i.id, { status: 'new' })} className="rounded-md border border-line px-3 py-1.5 hover:border-brand">
                          改回未處理
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
