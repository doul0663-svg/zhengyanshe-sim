'use client';

import { useEffect, useMemo, useState } from 'react';
import { fetchAllRows } from '@/lib/fetchAll';
import { supabase } from '@/lib/supabase/client';
import type { useWatchlist } from '@/lib/useWatchlist';

interface StockRow {
  code: string;
  name: string;
  industry: string | null;
}

const AUTO = '__industry__';
const NEW = '__new__';
/** 常見的族群名稱,點一下就建立並選用 */
const SUGGEST = ['半導體', 'AI 概念', '金融', '航運', '電動車', '高股息'];

/**
 * 加入自選股:輸入代號或名稱就會列出符合的股票,按「加入」就好;
 * 也可以一次貼上多個代號(用空白或逗號隔開)。加入時可選分類,或讓系統依這檔的產業自動分類。
 */
export function AddToWatchlist({ watch }: { watch: ReturnType<typeof useWatchlist> }) {
  const [stocks, setStocks] = useState<StockRow[]>([]);
  const [q, setQ] = useState('');
  const [group, setGroup] = useState('');
  const [newName, setNewName] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetchAllRows<StockRow>((from, to) => supabase.from('stocks').select('code, name, industry').eq('is_active', true).order('code').range(from, to))
      .then((rows) => alive && setStocks(rows))
      .catch(() => alive && setStocks([]));
    return () => {
      alive = false;
    };
  }, []);

  const have = useMemo(() => new Set(watch.codes ?? []), [watch.codes]);
  const byCode = useMemo(() => new Map(stocks.map((s) => [s.code, s])), [stocks]);
  const tokens = q.split(/[\s,，、]+/).filter(Boolean);
  const multi = tokens.length > 1 && tokens.every((t) => byCode.has(t));
  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t || multi) return [];
    return stocks.filter((s) => s.code.toLowerCase().startsWith(t) || s.name.toLowerCase().includes(t)).slice(0, 8);
  }, [q, stocks, multi]);

  /** 這次加入要放進哪個分類(依產業時用該股的產業,沒有產業就未分類) */
  const targetGroup = async (s: StockRow): Promise<string | null> => {
    if (group === AUTO) {
      const g = s.industry?.trim() || null;
      if (g && !watch.groups.includes(g)) await watch.addGroup(g);
      return g;
    }
    return group && group !== NEW ? group : null;
  };

  const addOne = async (s: StockRow) => {
    if (have.has(s.code)) return;
    await watch.add(s.code, await targetGroup(s));
  };

  const addMany = async (list: StockRow[]) => {
    const fresh = list.filter((s) => !have.has(s.code));
    for (const s of fresh) await addOne(s);
    setMsg(fresh.length === 0 ? '這些股票都已在自選股裡。' : `已加入 ${fresh.length} 檔。`);
    setQ('');
  };

  const submit = async () => {
    if (multi) return addMany(tokens.map((t) => byCode.get(t)!));
    const first = results[0];
    if (first) {
      await addOne(first);
      setMsg(have.has(first.code) ? `${first.name} 已在自選股裡。` : `已加入 ${first.name}。`);
      setQ('');
    } else if (q.trim()) setMsg('找不到符合的股票。目前收錄上市與上櫃的一般股票（另有 0050、0056），不含興櫃與其他 ETF。');
  };

  const createGroup = async (name: string) => {
    const n = name.trim();
    if (!n) return;
    await watch.addGroup(n);
    setGroup(n);
    setNewName('');
  };

  return (
    <section className="card space-y-3 p-5" aria-label="加入自選股">
      <h2 className="text-lg font-bold">加入自選股</h2>
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative min-w-0 flex-1">
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setMsg(null);
            }}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
            placeholder="輸入股票代號或名稱，例如 2330 或 台積電"
            aria-label="股票代號或名稱"
            className="w-full rounded-md border border-line bg-surface px-3 py-2.5 text-body text-ink placeholder:text-ink-mute"
            inputMode="search"
            autoComplete="off"
          />
        </div>
        <label className="flex items-center gap-2 text-body-sm text-ink-soft sm:shrink-0">
          加入到
          <select value={group} onChange={(e) => setGroup(e.target.value)} className="min-h-11 rounded-md border border-line bg-surface px-2 text-body text-ink" aria-label="加入到哪個分類">
            <option value="">未分類</option>
            <option value={AUTO}>依產業自動分類</option>
            {watch.groups.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
            <option value={NEW}>＋ 新增分類…</option>
          </select>
        </label>
      </div>

      {group === NEW && (
        <div className="space-y-2 rounded-md bg-paper p-3">
          <div className="flex gap-2">
            <input
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && createGroup(newName)}
              maxLength={30}
              placeholder="分類名稱，例如 AI 概念股"
              className="min-w-0 flex-1 rounded-md border border-line bg-surface px-3 py-2 text-body text-ink placeholder:text-ink-mute"
            />
            <button onClick={() => createGroup(newName)} className="btn-primary">
              建立
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {SUGGEST.filter((n) => !watch.groups.includes(n)).map((n) => (
              <button key={n} onClick={() => createGroup(n)} className="chip-neutral hover:bg-brand/10">
                ＋ {n}
              </button>
            ))}
          </div>
        </div>
      )}

      {multi && (
        <p className="text-body-sm text-ink-soft">
          偵測到 {tokens.length} 個代號：{tokens.map((t) => byCode.get(t)!.name).join('、')}。
          <button onClick={submit} className="btn-primary ml-2 !min-h-9">
            全部加入
          </button>
        </p>
      )}

      {results.length > 0 && (
        <ul className="divide-y divide-line-soft rounded-md border border-line">
          {results.map((s) => (
            <li key={s.code} className="flex min-h-12 items-center justify-between gap-3 px-3 py-2">
              <span className="min-w-0 text-body">
                <span className="num mr-2 text-ink-soft">{s.code}</span>
                {s.name}
                {s.industry && <span className="ml-2 text-body-sm text-ink-mute">{s.industry}</span>}
              </span>
              {have.has(s.code) ? (
                <span className="shrink-0 text-body-sm text-ink-mute">已加入 ✓</span>
              ) : (
                <button onClick={() => addOne(s).then(() => setMsg(`已加入 ${s.name}。`))} className="btn-primary shrink-0 !min-h-9">
                  加入
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {msg && (
        <p role="status" className="text-body-sm text-brand">
          {msg}
        </p>
      )}
      <p className="text-caption text-ink-mute">按 Enter 會加入第一個結果。可以一次貼上多個代號，用空白或逗號隔開，例如「2330 2317 2454」。</p>
    </section>
  );
}
