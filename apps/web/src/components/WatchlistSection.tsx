'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { limitState } from '@zys/shared';
import { fmtYmd, fmtInt, fmtPct, fmtPrice, fmtSigned, limitChip, trendColor } from '@/lib/format';
import type { Quote } from '@/lib/hooks';
import { supabase } from '@/lib/supabase/client';
import type { useWatchlist } from '@/lib/useWatchlist';

export interface Base {
  name: string;
  close: number | null;
  prev: number | null;
  date: string | null;
  volume: number | null;
}


/** 這份自選股現在顯示的是「即時價」還是「收盤價」:說清楚,新手才不會把收盤價當成現在的價格 */
export function quoteSourceLabel(codes: string[], base: Map<string, Base>, quotes: Map<string, Quote> | undefined, closedToday: boolean, today: string): { text: string; live: boolean } | null {
  if (codes.length === 0) return null;
  const hhmm = (iso: string) => new Date(iso).toLocaleTimeString('zh-TW', { timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', hour12: false });
  let liveAt = null as string | null;
  let staleAt = null as string | null;
  let closeDate = null as string | null;
  for (const code of codes) {
    const b = base.get(code);
    const q = quotes?.get(code);
    const official = closedToday && b?.date === today && b.close !== null;
    if (!official && q?.price != null) {
      const fresh = Date.now() - new Date(q.updated_at).getTime() <= 10 * 60_000;
      if (fresh) liveAt = !liveAt || q.updated_at > liveAt ? q.updated_at : liveAt;
      else staleAt = !staleAt || q.updated_at > staleAt ? q.updated_at : staleAt;
    } else if (b?.date && (!closeDate || b.date > closeDate)) closeDate = b.date;
  }
  if (liveAt) return { text: `即時價（${hhmm(liveAt)} 更新）${staleAt || closeDate ? '；沒有即時報價的股票顯示最近收盤價' : ''}`, live: true };
  if (staleAt) return { text: `報價程式未開啟，顯示最後一筆報價（${hhmm(staleAt)}）`, live: false };
  return closeDate ? { text: `收盤價 ${fmtYmd(closeDate)}`, live: false } : null;
}

/** 告訴報價引擎「有人在看這些股票」,它才會抓這些股票的即時報價(個股頁也是同樣做法) */
export function useWatchBeat(codes: string[]) {
  useEffect(() => {
    if (codes.length === 0) return;
    let alive = true;
    const beat = async () => {
      const { data } = await supabase.auth.getUser();
      if (!alive || !data.user) return;
      await supabase.from('watch_heartbeats').upsert(codes.map((code) => ({ user_id: data.user!.id, code, last_seen: new Date().toISOString() })));
    };
    beat();
    const id = setInterval(beat, 20_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codes.join(',')]);
}

/** 自選股的名稱與最近兩個交易日收盤(沒有即時報價時顯示用) */
export function useWatchBase(codes: string[]) {
  const [map, setMap] = useState<Map<string, Base>>(new Map());
  const key = codes.join(',');
  useEffect(() => {
    if (codes.length === 0) {
      setMap(new Map());
      return;
    }
    let alive = true;
    (async () => {
      const cutoff = new Date(Date.now() - 12 * 86_400_000).toISOString().slice(0, 10);
      const [names, bars] = await Promise.all([
        supabase.from('stocks').select('code, name').in('code', codes),
        supabase.from('daily_bars').select('code, date, close, volume').in('code', codes).gte('date', cutoff).order('date', { ascending: false }).limit(codes.length * 8),
      ]);
      if (!alive) return;
      const out = new Map<string, Base>();
      for (const s of names.data ?? []) out.set(s.code as string, { name: s.name as string, close: null, prev: null, date: null, volume: null });
      const seen = new Map<string, number>();
      for (const r of bars.data ?? []) {
        const code = r.code as string;
        const b = out.get(code);
        if (!b) continue;
        const n = (seen.get(code) ?? 0) + 1;
        seen.set(code, n);
        if (n === 1) Object.assign(b, { close: Number(r.close), date: r.date as string, volume: Number(r.volume) });
        else if (n === 2) b.prev = Number(r.close);
      }
      setMap(out);
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return map;
}


export type WatchApi = ReturnType<typeof useWatchlist>;

/** 自選股:可以分成自己取名的分類;每檔股票用右邊的下拉選單換分類。 */
export function WatchlistSection({ watch, base, quotes, closedToday, today }: { watch: WatchApi; base: Map<string, Base>; quotes: Map<string, Quote> | undefined; closedToday: boolean; today: string }) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const rows = watch.rows ?? [];
  const sections: { name: string | null; codes: string[] }[] = [
    ...watch.groups.map((g) => ({ name: g as string | null, codes: rows.filter((r) => r.group_name === g).map((r) => r.code) })),
    { name: null, codes: rows.filter((r) => !r.group_name || !watch.groups.includes(r.group_name)).map((r) => r.code) },
  ].filter((sec) => sec.name !== null || sec.codes.length > 0 || watch.groups.length === 0);

  const submit = async () => {
    await watch.addGroup(draft);
    setDraft('');
    setAdding(false);
  };

  return (
    <section className="card p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">我的清單</h2>
        {adding ? (
          <span className="flex items-center gap-2">
            <input
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submit();
                if (e.key === 'Escape') setAdding(false);
              }}
              maxLength={30}
              placeholder="分類名稱，例如 AI 概念股"
              className="w-48 rounded-md border border-line px-2 py-1 text-sm"
            />
            <button onClick={submit} className="rounded-md bg-brand px-3 py-1 text-sm text-white">
              新增
            </button>
            <button onClick={() => setAdding(false)} className="text-sm text-ink-mute hover:text-ink">
              取消
            </button>
          </span>
        ) : (
          <button onClick={() => setAdding(true)} className="rounded-md border border-line bg-surface px-3 py-1 text-sm text-ink-soft hover:bg-paper">
            ＋ 新增分類
          </button>
        )}
      </div>

      {watch.error ? (
        <p className="alert-warn">自選股讀取失敗：{watch.error}（資料表可能尚未建立）</p>
      ) : watch.codes === null ? (
        <div className="space-y-2" aria-label="載入中">
          <div className="sk-line w-2/3" />
          <div className="sk-line w-1/2" />
        </div>
      ) : rows.length === 0 && watch.groups.length === 0 ? (
        <div className="empty">
          <h3>還沒有自選股</h3>
          <p>在上方輸入股票代號或名稱就能加入。</p>
        </div>
      ) : (
        <div className="space-y-5">
          {sections.map((sec) => (
            <div key={sec.name ?? '__none'}>
              {(watch.groups.length > 0 || sec.name !== null) && (
                <div className="mb-1 flex items-center gap-3">
                  <h3 className="text-sm font-bold text-ink">{sec.name ?? '未分類'}</h3>
                  <span className="text-xs text-ink-mute">{sec.codes.length} 檔</span>
                  {sec.name !== null && (
                    <>
                      <button
                        onClick={() => {
                          const n = window.prompt('分類的新名稱', sec.name!);
                          if (n) watch.renameGroup(sec.name!, n);
                        }}
                        className="text-xs text-brand hover:underline"
                      >
                        改名
                      </button>
                      <button
                        onClick={() => {
                          if (window.confirm(`刪除分類「${sec.name}」？裡面的股票會移到「未分類」，不會從自選股移除。`)) watch.removeGroup(sec.name!);
                        }}
                        className="text-xs text-ink-mute hover:text-up"
                      >
                        刪除分類
                      </button>
                    </>
                  )}
                </div>
              )}
              {sec.codes.length === 0 ? (
                <p className="rounded-md bg-paper px-3 py-2 text-xs text-ink-mute">這個分類還沒有股票。在其他分類的股票右邊，用下拉選單把它換到這裡。</p>
              ) : (
                <div className="scroll-x">
                  <table className="w-full min-w-[640px] text-sm">
                    <thead>
                      <tr className="border-b border-line text-left text-xs text-ink-mute">
                        <th className="py-2 font-normal">股票</th>
                        <th className="text-right font-normal">現價</th>
                        <th className="text-right font-normal">漲跌</th>
                        <th className="text-right font-normal">漲跌幅</th>
                        <th className="text-right font-normal">成交量（張）</th>
                        <th className="pl-3 font-normal">分類</th>
                        <th className="w-8" />
                      </tr>
                    </thead>
                    <tbody>
                      {sec.codes.map((code) => {
                        const b = base.get(code);
                        const live = quotes?.get(code);
                        // 收盤後且今天的正式日 K 已入庫 → 用收盤價;盤中有即時報價用即時;否則用最近一個交易日的收盤
                        const official = closedToday && b?.date === today && b.close !== null;
                        const useLive = !official && live?.price != null;
                        const price = useLive ? live!.price : (b?.close ?? null);
                        const prev = useLive ? (live!.prev_close ?? b?.prev ?? null) : (b?.prev ?? null);
                        const change = price !== null && prev ? price - prev : null;
                        const cur = rows.find((r) => r.code === code)?.group_name ?? '';
                        return (
                          <tr key={code} className="border-b border-line/60">
                            <td className="py-2">
                              <Link href={`/stock/${code}`} className="hover:text-brand">
                                <span className="num mr-1.5 text-ink-soft">{code}</span>
                                {b?.name ?? ''}
                              </Link>
                            </td>
                            <td className={`num text-right ${trendColor(change)}`}>
                              <span className={limitChip(limitState(price, prev))} title={limitState(price, prev) === 'up' ? '漲停' : limitState(price, prev) === 'down' ? '跌停' : undefined}>
                                {fmtPrice(price)}
                              </span>
                            </td>
                            <td className={`num text-right ${trendColor(change)}`}>{fmtSigned(change)}</td>
                            <td className={`num text-right ${trendColor(change)}`}>{change !== null && prev ? fmtPct((change / prev) * 100) : '—'}</td>
                            <td className="num text-right">{fmtInt(useLive ? live!.volume : b?.volume)}</td>
                            <td className="pl-3">
                              <select value={watch.groups.includes(cur) ? cur : ''} onChange={(e) => watch.setGroup(code, e.target.value || null)} className="rounded border border-line bg-surface px-1.5 py-0.5 text-xs" aria-label="分類">
                                <option value="">未分類</option>
                                {watch.groups.map((g) => (
                                  <option key={g} value={g}>
                                    {g}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="text-right">
                              <button onClick={() => watch.toggle(code)} title="從自選股移除" aria-label="從自選股移除" className="text-amber-500 hover:text-ink-mute">
                                ★
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {(() => {
        const src = quoteSourceLabel(rows.map((r) => r.code), base, quotes, closedToday, today);
        return (
          <p className="mt-3 text-body-sm text-ink-mute">
            {src && <span className={`mr-2 font-medium ${src.live ? 'text-down' : 'text-ink-soft'}`}>目前顯示：{src.text}</span>}
            盤中有手機報價程式在跑時才有即時價，其他時間顯示最近一個交易日的收盤價。
          </p>
        );
      })()}
    </section>
  );
}


/** 首頁的自選股摘要:最多列 8 檔(代號、名稱、現價、漲跌幅),管理與加入到「自選股」頁 */
export function WatchlistCompact({ watch, base, quotes, closedToday, today }: { watch: WatchApi; base: Map<string, Base>; quotes: Map<string, Quote> | undefined; closedToday: boolean; today: string }) {
  const rows = watch.rows ?? [];
  const shown = rows.slice(0, 8);
  return (
    <section className="card p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold">自選股</h2>
        <Link href="/watchlist" className="text-body-sm font-medium text-brand hover:underline">
          {rows.length > 0 ? `全部 ${rows.length} 檔・管理 →` : '加入股票 →'}
        </Link>
      </div>
      {watch.error ? (
        <p className="alert-warn">自選股讀取失敗：{watch.error}（資料表可能尚未建立）</p>
      ) : watch.codes === null ? (
        <div className="space-y-2" aria-label="載入中">
          <div className="sk-line w-2/3" />
          <div className="sk-line w-1/2" />
        </div>
      ) : rows.length === 0 ? (
        <div className="empty">
          <h3>還沒有自選股</h3>
          <p>輸入股票代號或名稱就能加入，也可以分類。</p>
          <Link href="/watchlist" className="btn-primary mt-3 inline-flex">
            加入第一檔股票
          </Link>
        </div>
      ) : (
        <>
        {(() => {
          const src = quoteSourceLabel(rows.map((r) => r.code), base, quotes, closedToday, today);
          return src ? <p className={`-mt-1 mb-2 text-caption ${src.live ? 'text-down' : 'text-ink-mute'}`}>{src.text}</p> : null;
        })()}
        <ul className="divide-y divide-line-soft">
          {shown.map((r) => {
            const b = base.get(r.code);
            const live = quotes?.get(r.code);
            const official = closedToday && b?.date === today && b.close !== null;
            const useLive = !official && live?.price != null;
            const price = useLive ? live!.price : (b?.close ?? null);
            const prev = useLive ? (live!.prev_close ?? b?.prev ?? null) : (b?.prev ?? null);
            const change = price !== null && prev ? price - prev : null;
            return (
              <li key={r.code}>
                <Link href={`/stock/${r.code}`} className="flex min-h-12 items-center justify-between gap-3 py-2 hover:text-brand">
                  <span className="min-w-0 truncate">
                    <span className="num mr-1.5 text-ink-soft">{r.code}</span>
                    {b?.name ?? ''}
                  </span>
                  <span className={`num shrink-0 text-right ${trendColor(change)}`}>
                    {fmtPrice(price)}
                    <span className="ml-2 text-body-sm">{change !== null && prev ? fmtPct((change / prev) * 100) : '—'}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        </>
      )}
    </section>
  );
}
