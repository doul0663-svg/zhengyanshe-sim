'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { changePct, isAfterClose, isWeekend, limitState, taipeiParts, type HeatStock } from '@zys/shared';
import { fmtInt, fmtPct, fmtPrice, fmtSigned, limitChip, trendColor } from '@/lib/format';
import { isStale, useQuotes } from '@/lib/hooks';
import { supabase } from '@/lib/supabase/client';
import { useHeatmap } from '@/lib/useHeatmap';
import { useWatchlist } from '@/lib/useWatchlist';
import { usePolling } from '@/lib/hooks';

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
  const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

  return (
    <div className="space-y-6">
      <section className="card p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="label">加權指數</p>
          {useLive && isStale(live) && !(closedToday && (live?.quote_time ?? '') >= '13:25:00') && <span className="text-xs text-amber-700">報價更新延遲</span>}
        </div>
        <div className="mt-1 flex flex-wrap items-baseline gap-x-4">
          <p className={`num text-3xl font-medium ${trendColor(idxChange)}`}>{fmtPrice(price)}</p>
          <p className={`num text-sm ${trendColor(idxChange)}`}>
            {fmtSigned(idxChange)}
            {idxChange !== null && prevClose ? `(${fmtPct((idxChange / prevClose) * 100)})` : ''}
          </p>
          <p className="text-xs text-ink-faint">
            {useLive ? `盤中即時 · 更新 ${live?.quote_time ?? '—'}` : official ? `${md(official.date)} 官方收盤(收盤後約 14:30 自動更新;盤中即時報價需開啟手機報價程式)` : '尚無資料'}
          </p>
        </div>
      </section>

      <section className="card p-5">
        <h2 className="mb-3 text-lg font-bold">自選股</h2>
        {watch.error ? (
          <p className="text-sm text-amber-700">自選股讀取失敗:{watch.error}(資料表可能尚未建立)</p>
        ) : watch.codes === null ? (
          <p className="text-sm text-ink-faint">載入中…</p>
        ) : codes.length === 0 ? (
          <p className="text-sm text-ink-soft">還沒有自選股。用上方搜尋列找一檔股票,在個股頁標題旁點「☆」加入。</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-ink-faint">
                  <th className="py-2 font-normal">股票</th>
                  <th className="text-right font-normal">現價</th>
                  <th className="text-right font-normal">漲跌</th>
                  <th className="text-right font-normal">漲跌幅</th>
                  <th className="text-right font-normal">成交量(張)</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody>
                {codes.map((code) => {
                  const b = base.get(code);
                  const live = q?.get(code);
                  // 收盤後且今天的正式日 K 已入庫 → 用收盤價;盤中有即時報價用即時;否則用最近一個交易日的收盤
                  const official = closedToday && b?.date === nowParts.date && b.close !== null;
                  const useLive = !official && live?.price != null;
                  const price = useLive ? live!.price : (b?.close ?? null);
                  const prev = useLive ? (live!.prev_close ?? b?.prev ?? null) : (b?.prev ?? null);
                  const change = price !== null && prev ? price - prev : null;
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
                      <td className="text-right">
                        <button onClick={() => watch.toggle(code)} title="從自選股移除" aria-label="從自選股移除" className="text-amber-500 hover:text-ink-faint">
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
        <p className="mt-3 text-xs text-ink-faint">盤中有手機報價程式在跑時顯示即時價;其他時間顯示最近一個交易日的收盤資料。</p>
      </section>

      <Rankings stocks={heat.data?.stocks} date={heat.data?.date} loading={heat.data === undefined && !heat.error} />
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
        {date && <span className="ml-2 text-sm font-normal text-ink-faint">資料日 {date} · 上市股,成交金額 1 億元以上</span>}
      </h2>
      {loading && <p className="text-sm text-ink-faint">載入中…</p>}
      {!loading && !lists && <p className="text-sm text-ink-soft">尚無排行資料(每個交易日收盤後更新)。</p>}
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
                <span className="ml-2 text-xs text-ink-faint">{showValue ? `${(r.value / 1e8).toFixed(0)} 億` : fmtPrice(r.close)}</span>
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
