'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { changePct, isAfterClose, isWeekend, limitState, taipeiParts, type HeatStock } from '@zys/shared';
import { fmtYmd, fmtInt, fmtPct, fmtPrice, fmtSigned, limitChip, trendColor } from '@/lib/format';
import { isStale, useQuotes, type Quote } from '@/lib/hooks';
import { supabase } from '@/lib/supabase/client';
import { useHeatmap } from '@/lib/useHeatmap';
import { BIG_PRICE_CLASS, BigPrice, ChangeLine } from '@/components/PriceDisplay';
import { useWatchlist } from '@/lib/useWatchlist';
import { usePolling } from '@/lib/hooks';
import { useIndexChart } from '@/lib/useIndexChart';

const StockCharts = dynamic(() => import('@/components/StockCharts').then((m) => m.StockCharts), {
  ssr: false,
  loading: () => <div className="h-64 skeleton" />,
});

interface Base {
  name: string;
  close: number | null;
  prev: number | null;
  date: string | null;
  volume: number | null;
}

/** 總覽:加權指數、自選股、今日市場排行(上市股,依熱力圖資料)。 */
export default function DashboardPage() {
  const watch = useWatchlist();
  const codes = watch.codes ?? [];
  const quotes = useQuotes(['t00', ...codes]);
  const heat = useHeatmap();
  const indexOfficial = useIndexOfficial();
  const indexChart = useIndexChart('spot');
  const base = useWatchBase(codes);

  // 告訴報價引擎「有人在看這些股票」,它才會抓這些股票的即時報價(個股頁也是同樣做法)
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

  const nowParts = taipeiParts();
  const closedToday = !isWeekend(nowParts) && isAfterClose(nowParts);
  const q = quotes.data;
  const live = q?.get('t00');
  const official = indexOfficial.data;
  // 官方收盤已經入庫(收盤後約 14:30)就改用它;沒有今天的即時報價(手機報價程式沒開、或已被早上清掉)時也用最近一個交易日的官方收盤
  const officialToday = closedToday && official?.date === nowParts.date;
  const liveToday = !!live?.price && new Date(live.updated_at).toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' }) === nowParts.date;
  const useLive = liveToday && !officialToday;
  const price = useLive ? live!.price : (official?.close ?? null);
  const prevClose = useLive ? (live!.prev_close ?? null) : (official?.prev ?? null);
  const idxChange = price != null && prevClose ? price - prevClose : null;
  const md = (d: string) => fmtYmd(d);

  return (
    // 電腦版(≥lg):左邊大盤 K 線、右邊自選股,排行榜橫跨整列;手機與平板維持單欄
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:items-start">
      <section className="card order-2 p-5 lg:order-none">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <Link href="/taiex" className="label hover:text-brand">加權指數 · 點此看台指完整頁面<span className="hidden sm:inline">（現貨、期貨、比較）</span>→</Link>
          {useLive && isStale(live) && !(closedToday && (live?.quote_time ?? '') >= '13:25:00') && <span className="text-xs text-warn">報價更新延遲</span>}
        </div>
        <div className="mt-1 flex flex-wrap items-baseline gap-x-4">
          <p className={`${BIG_PRICE_CLASS} !text-[2rem] sm:!text-[2.5rem] ${trendColor(idxChange)}`} style={{ letterSpacing: 0 }}>
            <BigPrice value={price} />
          </p>
          <ChangeLine change={idxChange} pct={idxChange !== null && prevClose ? (idxChange / prevClose) * 100 : null} />
          <p className="w-full text-caption text-ink-mute sm:w-auto">
            {useLive ? `盤中即時 · 更新 ${live?.quote_time ?? '—'}` : official ? <>{md(official.date)} 官方收盤<span className="hidden sm:inline">（收盤後約 14:30 自動更新；盤中即時報價需開啟手機報價程式）</span></> : '尚無資料'}
          </p>
        </div>
        {indexChart.data && (
          <div className="mt-3">
            <StockCharts data={indexChart.data} panes={['price']} />
            <p className="mt-2 text-right text-body-sm">
              <Link href="/taiex" className="text-brand hover:underline">看台指完整頁面：技術指標、期貨日夜盤、期現貨基差 →</Link>
            </p>
          </div>
        )}
      </section>

      <div className="order-1 lg:order-none">
        <WatchlistSection watch={watch} base={base} quotes={q} closedToday={closedToday} today={nowParts.date} />
      </div>

      <div className="order-3 lg:order-none lg:col-span-2">
        <Rankings stocks={heat.data?.stocks} date={heat.data?.date} loading={heat.data === undefined && !heat.error} />
      </div>
    </div>
  );
}

/** 自選股的名稱與最近兩個交易日收盤(沒有即時報價時顯示用) */
function useWatchBase(codes: string[]) {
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

type Row = { code: string; name: string; close: number; pct: number; value: number; limit: 'up' | 'down' | null };

function Rankings({ stocks, date, loading }: { stocks: HeatStock[] | undefined; date: string | undefined; loading: boolean }) {
  const lists = useMemo(() => {
    if (!stocks) return null;
    // 成交金額太小的股票漲跌幅沒有參考性,排行只看成交金額至少 1 億元的
    const rows: Row[] = stocks.filter((s) => s.value >= 1e8).map((s) => ({ code: s.code, name: s.name, close: s.close, pct: changePct(s), value: s.value, limit: limitState(s.close, s.prev) }));
    return {
      up: [...rows].sort((a, b) => b.pct - a.pct).slice(0, 10),
      down: [...rows].sort((a, b) => a.pct - b.pct).slice(0, 10),
      value: [...stocks].sort((a, b) => b.value - a.value).slice(0, 10).map((s) => ({ code: s.code, name: s.name, close: s.close, pct: changePct(s), value: s.value, limit: limitState(s.close, s.prev) })),
    };
  }, [stocks]);

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-bold">
        市場排行
        {date && <span className="ml-2 text-sm font-normal text-ink-mute">資料日 {fmtYmd(date)} · 上市股，成交金額 1 億元以上</span>}
      </h2>
      {loading && (
        <div className="grid gap-3 lg:grid-cols-3" role="status" aria-label="載入中">
          {[0, 1, 2].map((i) => (
            <div key={i} className="card space-y-3 p-4">
              <div className="sk-title" />
              {[0, 1, 2, 3, 4, 5].map((j) => (
                <div key={j} className="sk-line" />
              ))}
            </div>
          ))}
        </div>
      )}
      {!loading && !lists && <p className="text-sm text-ink-soft">尚無排行資料（每個交易日收盤後更新）。</p>}
      {lists && (
        <div className="grid gap-3 lg:grid-cols-3">
          <RankCard title="漲幅前 10" rows={lists.up} />
          <RankCard title="跌幅前 10" rows={lists.down} />
          <RankCard title="成交金額前 10" rows={lists.value} showValue />
        </div>
      )}
    </section>
  );
}

function RankCard({ title, rows, showValue }: { title: string; rows: Row[]; showValue?: boolean }) {
  return (
    <div className="card p-4">
      <h3 className="mb-2 text-sm font-bold">{title}</h3>
      <ul className="divide-y divide-line/60 text-sm">
        {rows.map((r) => (
          <li key={r.code}>
            <Link href={`/stock/${r.code}`} className="flex items-center justify-between gap-2 py-1.5 hover:text-brand">
              <span className="min-w-0 truncate">
                <span className="num mr-1.5 text-ink-soft">{r.code}</span>
                {r.name}
              </span>
              <span className="num shrink-0 text-right">
                <span className={r.limit ? limitChip(r.limit) : trendColor(r.pct)} title={r.limit === 'up' ? '漲停' : r.limit === 'down' ? '跌停' : undefined}>
                  {fmtPct(r.pct)}
                </span>
                <span className="ml-2 text-xs text-ink-mute">{showValue ? `${(r.value / 1e8).toFixed(0)} 億` : fmtPrice(r.close)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** 加權指數最近兩個交易日的官方收盤(每分鐘重讀,收盤後公布時畫面自己換成官方收盤) */
function useIndexOfficial() {
  return usePolling(async () => {
    const { data } = await supabase.from('index_daily').select('date, close').order('date', { ascending: false }).limit(2);
    const [a, b] = data ?? [];
    return a ? { date: a.date as string, close: Number(a.close), prev: b ? Number(b.close) : null } : null;
  }, 60_000);
}

type WatchApi = ReturnType<typeof useWatchlist>;

/** 自選股:可以分成自己取名的分類;每檔股票用右邊的下拉選單換分類。 */
function WatchlistSection({ watch, base, quotes, closedToday, today }: { watch: WatchApi; base: Map<string, Base>; quotes: Map<string, Quote> | undefined; closedToday: boolean; today: string }) {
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
        <h2 className="text-lg font-bold">自選股</h2>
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
          <h3>還沒有自選股，三步開始</h3>
          <ol className="mx-auto mt-2 max-w-sm space-y-1 text-left text-body-sm text-ink-soft">
            <li>1．用搜尋找一檔股票（手機點下方「搜尋」，例如 <Link href="/stock/2330" className="text-brand hover:underline">台積電 2330</Link>）。</li>
            <li>2．在個股頁標題旁點「☆」加入自選股。</li>
            <li>3．回到這裡看漲跌，也可以到個股頁的「AI 分析」問問題。</li>
          </ol>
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
      <p className="mt-3 text-xs text-ink-mute">盤中有手機報價程式在跑時顯示即時價；其他時間顯示最近一個交易日的收盤資料。</p>
    </section>
  );
}
