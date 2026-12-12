'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { changePct, isAfterClose, isWeekend, limitState, taipeiParts, type HeatStock } from '@zys/shared';
import { fmtYmd, fmtPct, fmtPrice, limitChip, trendColor } from '@/lib/format';
import { isTwTradingDate } from '@/lib/expectedDate';
import { isStale, useQuotes, usePolling } from '@/lib/hooks';
import { supabase } from '@/lib/supabase/client';
import { useHeatmap } from '@/lib/useHeatmap';
import { BIG_PRICE_CLASS, BigPrice } from '@/components/PriceDisplay';
import { useIndexChart } from '@/lib/useIndexChart';

const StockCharts = dynamic(() => import('@/components/StockCharts').then((m) => m.StockCharts), {
  ssr: false,
  loading: () => <div className="h-64 skeleton" />,
});

const WEEK = ['日', '一', '二', '三', '四', '五', '六'];

/** 總覽:加權指數與今日盤勢、市場排行與市場觀測(上市股,依熱力圖資料)。 */
export default function DashboardPage() {
  const quotes = useQuotes(['t00']);
  const heat = useHeatmap();
  const indexOfficial = useIndexOfficial();
  const indexChart = useIndexChart('spot');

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
  const idxPct = idxChange !== null && prevClose ? (idxChange / prevClose) * 100 : null;

  // 觀測條:今天的日期與台股狀態(週末、國定假日、颱風假都算休市)
  const trading = isTwTradingDate(nowParts.date);
  const status = !trading ? '休市' : nowParts.minutesOfDay < 9 * 60 ? '開盤前' : nowParts.minutesOfDay <= 13 * 60 + 30 ? '盤中' : '已收盤';
  const weekday = WEEK[new Date(`${nowParts.date}T00:00:00Z`).getUTCDay()];

  const arrow = idxChange === null ? '' : idxChange > 0 ? '▲' : idxChange < 0 ? '▼' : '';
  const sign = (n: number) => (n > 0 ? '上漲' : n < 0 ? '下跌' : '持平');

  return (
    <div className="space-y-4">
      {/* 左右兩欄等高:右欄最後一張卡會撐滿,兩欄底部對齊 */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
        <section className="card p-4 sm:p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-caption text-ink-mute">
            <span>
              <span className="tracking-widest">加權指數</span>　
              <span className="font-medium text-ink-soft">{fmtYmd(nowParts.date)} 週{weekday}</span>　
              <span className={status === '盤中' ? 'font-medium text-down' : ''}>{status}</span>
            </span>
            <span title="盤中即時報價需開啟手機報價程式">
              {useLive && isStale(live) && !(closedToday && (live?.quote_time ?? '') >= '13:25:00') ? (
                <span className="text-warn">報價更新延遲</span>
              ) : useLive ? (
                `盤中即時，更新 ${live?.quote_time ?? '—'}`
              ) : (
                official ? `${fmtYmd(official.date)} 證交所官方收盤，收盤後約 14:30 更新` : '收盤後約 14:30 自動更新'
              )}
            </span>
          </div>

          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          {price !== null && idxChange !== null && idxPct !== null ? (
            <h1 className="mt-1 max-w-[30em] break-keep font-serif text-lg font-bold leading-snug sm:text-xl">
              {sign(idxChange)} {Math.abs(idxChange).toLocaleString('zh-TW', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} 點，{idxChange < 0 ? '跌幅' : '漲幅'} {fmtPct(idxPct).replace(/^[+−]/, '')}。
            </h1>
          ) : (
            <h1 className="mt-1 font-serif text-lg font-bold sm:text-xl">加權指數</h1>
          )}
          <Link href="/taiex" className="text-body-sm text-brand hover:underline">台指完整頁面（技術指標、期貨夜盤）→</Link>
          </div>

          <div className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <p className={`${BIG_PRICE_CLASS} !text-[2rem] sm:!text-[2.5rem] ${trendColor(idxChange)}`} style={{ letterSpacing: 0 }}>
              <BigPrice value={price} />
            </p>
            {idxChange !== null && idxPct !== null && (
              <p className={`num text-lg font-medium ${trendColor(idxChange)}`}>
                {arrow} {Math.abs(idxChange).toFixed(2)}　（{fmtPct(idxPct)}）
              </p>
            )}
          </div>
          {indexChart.data && (
            <div className="mt-3 border-t border-line-soft pt-2">
              <StockCharts data={indexChart.data} panes={['price']} priceHeight={homeChartHeight()} />
            </div>
          )}
        </section>

        <div className="flex flex-col gap-5 [&>*:last-child]:flex-1">
          <RankPanel stocks={heat.data?.stocks} date={heat.data?.date} loading={heat.data === undefined && !heat.error} />
        </div>
      </div>
    </div>
  );
}

type Row = { code: string; name: string; close: number; pct: number; value: number; limit: 'up' | 'down' | null };
type RankKey = 'up' | 'down' | 'value';
const RANK_TABS: { key: RankKey; label: string }[] = [
  { key: 'up', label: '漲幅' },
  { key: 'down', label: '跌幅' },
  { key: 'value', label: '成交金額' },
];

/** 市場排行:一張卡,用文字頁籤切換漲幅、跌幅、成交金額前 10 */
function RankPanel({ stocks, date, loading }: { stocks: HeatStock[] | undefined; date: string | undefined; loading: boolean }) {
  const [tab, setTab] = useState<RankKey>('up');
  const lists = useMemo(() => {
    if (!stocks) return null;
    // 成交金額太小的股票漲跌幅沒有參考性,漲跌幅排行只看成交金額至少 1 億元的
    const toRow = (s: HeatStock): Row => ({ code: s.code, name: s.name, close: s.close, pct: changePct(s), value: s.value, limit: limitState(s.close, s.prev) });
    const rows = stocks.filter((s) => s.value >= 1e8).map(toRow);
    return {
      up: [...rows].sort((a, b) => b.pct - a.pct).slice(0, 10),
      down: [...rows].sort((a, b) => a.pct - b.pct).slice(0, 10),
      value: [...stocks].sort((a, b) => b.value - a.value).slice(0, 10).map(toRow),
    };
  }, [stocks]);
  const rows = lists?.[tab] ?? [];

  return (
    <section className="card p-4 sm:p-5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-h2">市場排行</h2>
        {date && <span className="text-caption text-ink-mute">資料日 {fmtYmd(date)}</span>}
      </div>
      <div className="tabs mt-2" role="tablist" aria-label="排行種類">
        {RANK_TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} aria-current={tab === t.key ? 'page' : undefined} onClick={() => setTab(t.key)} className="tab">
            {t.label}
          </button>
        ))}
      </div>
      {loading && (
        <div className="space-y-3 pt-4" role="status" aria-label="載入中">
          {[0, 1, 2, 3, 4].map((j) => (
            <div key={j} className="sk-line" />
          ))}
        </div>
      )}
      {!loading && !lists && <p className="pt-3 text-sm text-ink-soft">尚無排行資料（每個交易日收盤後更新）。</p>}
      {lists && (
        <ul className="divide-y divide-line-soft">
          {rows.map((r, i) => (
            <li key={r.code}>
              <Link href={`/stock/${r.code}`} className="grid min-h-10 grid-cols-[1.25rem_1fr_auto] items-center gap-2 py-1 hover:text-brand">
                <span className="num text-caption text-ink-mute">{i + 1}</span>
                <span className="min-w-0 truncate text-sm">
                  <span className="num mr-1.5 text-caption text-ink-mute">{r.code}</span>
                  {r.name}
                </span>
                <span className="num text-right text-sm">
                  <span className="mr-2 text-ink-soft">{tab === 'value' ? `${(r.value / 1e8).toFixed(0)} 億` : fmtPrice(r.close)}</span>
                  <span className={`font-medium ${r.limit ? limitChip(r.limit) : trendColor(r.pct)}`} title={r.limit === 'up' ? '漲停' : r.limit === 'down' ? '跌停' : undefined}>
                    {r.pct > 0 ? '▲' : r.pct < 0 ? '▼' : ''} {fmtPct(r.pct).replace(/^[+−]/, '')}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <ObserveLine stocks={stocks} />
      <p className="mt-1 text-caption text-ink-mute">上市股；漲跌幅排行只看成交金額 1 億元以上。</p>
    </section>
  );
}

/** 首頁指數圖的高度:依螢幕可用高度縮放,讓整張卡片(含指數與圖)在一個畫面內看完 */
function homeChartHeight(): number {
  if (typeof window === 'undefined') return 300;
  if (window.innerWidth < 640) return 260;
  return Math.round(Math.max(200, Math.min(400, window.innerHeight - 380)));
}

/** 排行卡底部的一行市場觀測:上市成交金額與漲跌家數(由熱力圖資料算出) */
function ObserveLine({ stocks }: { stocks: HeatStock[] | undefined }) {
  const m = useMemo(() => {
    if (!stocks || stocks.length === 0) return null;
    let up = 0;
    let down = 0;
    let value = 0;
    for (const s of stocks) {
      value += s.value;
      const p = changePct(s);
      if (p > 0) up++;
      else if (p < 0) down++;
    }
    return { up, down, flat: stocks.length - up - down, value };
  }, [stocks]);
  if (!m) return null;
  const n = (v: number) => v.toLocaleString('zh-TW');
  return (
    <p className="num mt-2 flex flex-wrap justify-between gap-x-3 border-t border-line-soft pt-2 text-body-sm text-ink-soft">
      <span>
        成交 <span className="text-ink">{n(Math.round(m.value / 1e8))} 億</span>
      </span>
      <span>
        <span className="text-up">漲 {n(m.up)}</span>　平 {n(m.flat)}　<span className="text-down">跌 {n(m.down)}</span>
      </span>
    </p>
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
