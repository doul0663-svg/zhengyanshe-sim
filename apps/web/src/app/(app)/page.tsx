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
import { WatchlistCompact, useWatchBase, useWatchBeat } from '@/components/WatchlistSection';

const StockCharts = dynamic(() => import('@/components/StockCharts').then((m) => m.StockCharts), {
  ssr: false,
  loading: () => <div className="h-64 skeleton" />,
});

/** 總覽:加權指數、自選股、今日市場排行(上市股,依熱力圖資料)。 */
export default function DashboardPage() {
  const watch = useWatchlist();
  const codes = watch.codes ?? [];
  const quotes = useQuotes(['t00', ...codes]);
  const heat = useHeatmap();
  const indexOfficial = useIndexOfficial();
  const indexChart = useIndexChart('spot');
  const base = useWatchBase(codes);

  useWatchBeat(codes);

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
        <WatchlistCompact watch={watch} base={base} quotes={q} closedToday={closedToday} today={nowParts.date} />
      </div>

      <div className="order-3 lg:order-none lg:col-span-2">
        <Rankings stocks={heat.data?.stocks} date={heat.data?.date} loading={heat.data === undefined && !heat.error} />
      </div>
    </div>
  );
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
