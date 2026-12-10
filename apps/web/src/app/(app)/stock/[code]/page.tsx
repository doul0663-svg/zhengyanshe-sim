'use client';

import dynamic from 'next/dynamic';
import { use, useEffect, useMemo, useRef, useState } from 'react';
import { OrderBook } from '@/components/OrderBook';
import { ChartPatternTab } from '@/components/ChartPatternTab';
import { AiTab } from '@/components/AiTab';
import { ChipsTab } from '@/components/ChipsTab';
import { CompanyProfileTab } from '@/components/CompanyProfileTab';
import { NewsTab } from '@/components/NewsTab';
import { TradingStatusBadge } from '@/components/TradingStatusBadge';
import { ShareButton } from '@/components/ShareButton';
import { BIG_PRICE_CLASS, BigPrice, ChangeLine } from '@/components/PriceDisplay';
import { DividendsSection } from '@/components/DividendsSection';
import { FundamentalsTab } from '@/components/FundamentalsTab';
import { PatternTab } from '@/components/PatternTab';
import { SignalCards } from '@/components/SignalCards';
import { TrendTab } from '@/components/TrendTab';
import { StatusPanel, StatusStrip } from '@/components/StatusPanel';
import { fmtInt, fmtPct, fmtPrice, fmtSigned, fmtYmd, trendColor } from '@/lib/format';
import { isStale, useQuotes } from '@/lib/hooks';
import { limitChip } from '@/lib/format';
import { useWatchlist } from '@/lib/useWatchlist';
import { supabase } from '@/lib/supabase/client';
import { useChartData } from '@/lib/useChartData';
import { fetchAllRows } from '@/lib/fetchAll';
import { buildLiveBar, isAfterClose, isWeekend, limitState, taipeiParts } from '@zys/shared';
import { useChipData } from '@/lib/useChipData';
import { useCompanyProfile } from '@/lib/useCompanyProfile';
import { useFundamentalData } from '@/lib/useFundamentalData';

const StockCharts = dynamic(() => import('@/components/StockCharts').then((m) => m.StockCharts), {
  ssr: false,
  loading: () => <div className="card h-80 skeleton" />,
});

interface StockInfo {
  code: string;
  name: string;
  market: string;
  industry: string | null;
  is_etf: boolean;
  is_active: boolean;
}

/** 個股的 10 個分頁分成 5 組:第一層是組(手機用較短的名字),有多個分頁的組在下面多一排小標籤 */
const GROUPS: { key: string; short: string; tabs: string[] }[] = [
  { key: '報價', short: '報價', tabs: ['報價'] },
  { key: '圖表分析', short: '圖表', tabs: ['技術面', '型態', '價格形態', '轉折與通道'] },
  { key: '籌碼與基本面', short: '籌碼財務', tabs: ['籌碼面', '基本面'] },
  { key: '公司與消息', short: '公司消息', tabs: ['公司概況', '新聞'] },
  { key: 'AI 分析', short: 'AI', tabs: ['AI 分析'] },
];
const groupOf = (tab: string) => GROUPS.find((g) => g.tabs.includes(tab)) ?? GROUPS[0]!;

export default function StockPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const [info, setInfo] = useState<StockInfo | null | undefined>();
  const [tab, setTab] = useState('報價');
  const group = groupOf(tab);
  // 每一組記住上次看的分頁:切到別組再切回來,回到原本那一頁
  const lastInGroup = useRef<Record<string, string>>({});
  const choose = (t: string) => {
    lastInGroup.current[groupOf(t).key] = t;
    setTab(t);
    // 把分頁寫進網址(不新增瀏覽紀錄),分享連結時對方會直接看到同一頁
    try {
      const u = new URL(window.location.href);
      if (t === '報價') u.searchParams.delete('tab');
      else u.searchParams.set('tab', t);
      window.history.replaceState(null, '', u);
    } catch {
      /* 不影響使用 */
    }
  };
  // 開啟時若網址帶了 ?tab=,就直接顯示那一頁
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('tab');
    if (t && GROUPS.some((g) => g.tabs.includes(t))) {
      lastInGroup.current[groupOf(t).key] = t;
      setTab(t);
    }
  }, []);
  // 切換後把作用中的分頁捲到可見處,才看得出自己在哪一頁
  const tabsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    tabsRef.current?.querySelectorAll<HTMLElement>('[aria-current="page"]').forEach((el) => el.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }));
  }, [tab]);
  const chart = useChartData(code);
  const chips = useChipData(code);
  const fund = useFundamentalData(code);
  const profile = useCompanyProfile(code);
  const [knownCodes, setKnownCodes] = useState<Set<string>>(new Set());
  const watch = useWatchlist();
  const quotes = useQuotes([code]);
  const quote = quotes.data?.get(code);
  // 盤中用即時報價組出「今天這根」K 棒,讓最新一根 K 線跟著報價跳動;收盤後被正式日 K 取代
  const lastBarDate = chart.data?.bars[chart.data.bars.length - 1]?.date ?? null;
  // 收盤後(13:31 起)今天的 K 棒已經是最終的,型態判斷不用等官方日 K(官方資料常常很晚才出來);盤中則仍以正式 K 棒為準,避免型態一直閃爍
  const nowParts = taipeiParts();
  const closedToday = !isWeekend(nowParts) && isAfterClose(nowParts);
  // 收盤後只要今天的正式日 K 已經入庫,報價區就以它為準(收盤價),不再顯示盤中最後一筆舊報價
  const allBars = chart.data?.bars ?? [];
  // 沒有即時報價(例如冷門股沒人看、或非交易時間)時,改用最近一個交易日的正式收盤資料,不要讓報價區空白
  const lastBar = allBars.length > 0 ? allBars[allBars.length - 1]! : null;
  const official = lastBar && ((closedToday && lastBar.date === nowParts.date) || (!quote && !chart.loading)) ? lastBar : null;
  const officialPrev = official ? (allBars[allBars.length - 2] ?? null) : null;
  const liveBar = useMemo(
    () => buildLiveBar(quote ? { price: quote.price, open: quote.open, high: quote.high, low: quote.low, volume: quote.volume, updated_at: quote.updated_at, quote_time: quote.quote_time } : null, lastBarDate, taipeiParts().date, closedToday),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [quote?.price, quote?.open, quote?.high, quote?.low, quote?.volume, quote?.updated_at, quote?.quote_time, lastBarDate, closedToday],
  );

  const finalBar = closedToday ? liveBar : null;
  const analysis = useMemo(
    () => (finalBar && chart.data ? { ...chart, data: { ...chart.data, bars: [...chart.data.bars, finalBar] } } : chart),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chart, finalBar?.date, finalBar?.open, finalBar?.high, finalBar?.low, finalBar?.close, finalBar?.volume],
  );

  useEffect(() => {
    supabase
      .from('stocks')
      .select('*')
      .eq('code', code)
      .maybeSingle()
      .then(({ data }) => setInfo((data as StockInfo | null) ?? null));
  }, [code]);

  // 公司概況的競爭者若在清單內,可以直接點過去
  useEffect(() => {
    fetchAllRows<{ code: string }>((from, to) => supabase.from('stocks').select('code').order('code').range(from, to))
      .then((rows) => setKnownCodes(new Set(rows.map((r) => r.code))))
      .catch(() => setKnownCodes(new Set()));
  }, []);

  // 觀看心跳:讓 worker 知道有人正在看這檔,盤中才會抓它的報價
  useEffect(() => {
    let alive = true;
    const beat = async () => {
      const { data } = await supabase.auth.getUser();
      if (!alive || !data.user) return;
      await supabase
        .from('watch_heartbeats')
        .upsert({ user_id: data.user.id, code, last_seen: new Date().toISOString() });
    };
    beat();
    const id = setInterval(beat, 20_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [code]);

  if (info === undefined) return <div className="sk-card" role="status" aria-label="載入中" />;
  if (info === null || !info.is_active)
    return (
      <div className="card p-6">
        <h1 className="text-xl font-bold">找不到這檔股票</h1>
        <p className="mt-2 text-sm text-ink-soft">代號 {code} 不在社團開放的股票清單內。可請幹部在後台新增。</p>
      </div>
    );

  const price = official?.close ?? quote?.price ?? null;
  const prevClose = official ? (officialPrev?.close ?? quote?.prev_close ?? null) : (quote?.prev_close ?? null);
  const change = price !== null && prevClose ? price - prevClose : null;
  const pct = change !== null && prevClose ? (change / prevClose) * 100 : null;

  return (
    <div className="space-y-5">
      {tab !== '報價' && (
        // 非報價分頁:名稱與價格縮成一列,內容更早出現
        <div className="flex items-center justify-between gap-3">
          <h1 className="min-w-0 text-xl font-bold">
            {info.name} <span className="num text-body font-normal text-ink-mute">{info.code}</span>
            <button
              onClick={() => watch.toggle(code)}
              disabled={watch.codes === null}
              title={watch.codes?.includes(code) ? '從自選股移除' : '加入自選股'}
              aria-label={watch.codes?.includes(code) ? '從自選股移除' : '加入自選股'}
              className={`ml-2 align-middle text-xl ${watch.codes?.includes(code) ? 'text-amber-500' : 'text-ink-mute hover:text-amber-500'}`}
            >
              {watch.codes?.includes(code) ? '★' : '☆'}
            </button>
          </h1>
          <div className="flex shrink-0 items-baseline gap-2">
            <span className={`num text-xl font-medium ${trendColor(change)}`}>{fmtPrice(price)}</span>
            <span className={`num text-body-sm ${trendColor(change)}`}>{change === null || pct === null ? '' : `${change > 0 ? '▲' : change < 0 ? '▼' : ''}${Math.abs(pct).toFixed(2)}%`}</span>
          </div>
        </div>
      )}
      <div className={`flex flex-wrap items-end justify-between gap-3 ${tab !== '報價' ? 'hidden' : ''}`}>
        <div>
          <p className="label">
            {info.market === 'tse' ? '上市' : '上櫃'}
            {info.industry ? ` · ${info.industry}` : ''}
            {info.is_etf ? ' · ETF' : ''}
          </p>
          <h1 className="text-3xl font-bold">
            {info.name} <span className="num text-xl font-normal text-ink-mute">{info.code}</span>
            <button
              onClick={() => watch.toggle(code)}
              disabled={watch.codes === null}
              title={watch.codes?.includes(code) ? '從自選股移除' : '加入自選股'}
              aria-label={watch.codes?.includes(code) ? '從自選股移除' : '加入自選股'}
              className={`ml-3 align-middle text-2xl ${watch.codes?.includes(code) ? 'text-amber-500' : 'text-ink-mute hover:text-amber-500'}`}
            >
              {watch.codes?.includes(code) ? '★' : '☆'}
            </button>
            <ShareButton code={code} name={info.name} price={price} pct={pct} />
          </h1>
        </div>
        <div className="flex flex-col items-start gap-1.5 sm:items-end sm:text-right">
          <TradingStatusBadge code={code} />
          <p className={BIG_PRICE_CLASS} style={{ letterSpacing: 0 }}>
            <span className={limitState(price, prevClose) ? `${limitChip(limitState(price, prevClose))} px-2.5` : trendColor(change)} title={limitState(price, prevClose) === 'up' ? '漲停' : limitState(price, prevClose) === 'down' ? '跌停' : undefined}>
              <BigPrice value={price} />
            </span>
          </p>
          <ChangeLine change={change} pct={pct} />
        </div>
      </div>

      <div ref={tabsRef} className="space-y-2">
        <div className="relative">
          <nav className="tabs" aria-label="個股分頁">
            {GROUPS.map((g) => (
              <button key={g.key} onClick={() => choose(lastInGroup.current[g.key] ?? g.tabs[0]!)} aria-current={group.key === g.key ? 'page' : undefined} className="tab !px-2.5 sm:!px-3">
                <span className="sm:hidden">{g.short}</span>
                <span className="hidden sm:inline">{g.key}</span>
              </button>
            ))}
          </nav>
          {/* 右緣淡出:提示還有更多分頁可以左右滑(字級放大時才會出現) */}
          <div className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-paper to-transparent md:hidden" aria-hidden="true" />
        </div>
        {/* 第二層:這一組裡的分頁(只有一個分頁的組沒有這一排) */}
        {group.tabs.length > 1 && (
          <nav className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5" aria-label={`${group.key}分頁`}>
            {group.tabs.map((t) => (
              <button
                key={t}
                onClick={() => choose(t)}
                aria-current={tab === t ? 'page' : undefined}
                className={`min-h-9 shrink-0 whitespace-nowrap rounded-full border px-3.5 text-body-sm transition-colors ${tab === t ? 'border-brand bg-brand font-medium text-white' : 'border-line-strong bg-surface text-ink-soft hover:border-brand'}`}
              >
                {t}
              </button>
            ))}
          </nav>
        )}
      </div>

      <div>
        <div className="space-y-5">
          {tab === '技術面' ? (
            <TechTab chart={chart} liveBar={liveBar} />
          ) : tab === '型態' ? (
            <PatternTabBody chart={analysis} liveBar={liveBar} />
          ) : tab === '價格形態' ? (
            <ChartPatternTabBody chart={analysis} />
          ) : tab === '轉折與通道' ? (
            <TrendTabBody chart={analysis} />
          ) : tab === '籌碼面' ? (
            <ChipsTabBody chips={chips} code={code} />
          ) : tab === '基本面' ? (
            <div className="space-y-5">
              <FundamentalsTabBody fund={fund} industry={info.industry} />
              <DividendsSection code={code} />
            </div>
          ) : tab === 'AI 分析' ? (
            <AiTab code={code} name={info.name} industry={info.industry} chart={analysis.data ?? null} chips={chips.data ?? null} fund={fund.data ?? null} />
          ) : tab === '新聞' ? (
            <NewsTab code={code} name={info.name} />
          ) : tab === '公司概況' ? (
            <CompanyProfileTab state={profile} knownCodes={knownCodes} industry={info.industry} />
          ) : (
          <>
          {/* 日 K 還在載入時先顯示骨架,不要誤顯示成「沒有報價」 */}
          {chart.loading && !chart.data && <div className="card h-80 skeleton" role="status" aria-label="載入中" />}
          {chart.data && chart.data.bars.length > 0 && <StockCharts data={chart.data} panes={['price']} liveBar={liveBar} priceHeight={typeof window !== 'undefined' && window.innerWidth < 640 ? 300 : undefined} />}
          {chart.data && <StatusStrip statuses={chart.data.statuses} onMore={() => choose('技術面')} />}
          {chart.data && chart.data.bars.length === 0 && !chart.loading && (
            <div className="card p-5 text-sm text-ink-soft">這檔還沒有歷史日 K,K 線圖需要先回補資料。</div>
          )}
          {!quote && !official && chart.loading ? (
            <div className="card h-28 skeleton" />
          ) : !quote && !official ? (
            <div className="card p-6 text-sm text-ink-soft">
              尚無這檔股票的報價。盤中（09:00–13:30）開啟本頁後，約幾秒內會開始更新；非盤中時間可能沒有資料。
            </div>
          ) : (
            <>
              {!official && quote && isStale(quote) && (
                <p className="rounded-md bg-warn-soft px-3 py-2 text-sm text-warn">
                  報價更新延遲：最後更新 {quote.quote_time ?? '—'}。若現在是盤中，請稍候或重新整理；收盤後會改顯示收盤價。
                </p>
              )}
              <div className="card grid grid-cols-3 gap-x-4 gap-y-3 p-4 text-sm sm:grid-cols-4 sm:gap-x-6 sm:p-5">
                <Cell k="開盤" v={fmtPrice(official?.open ?? quote?.open)} />
                <Cell k="最高" v={fmtPrice(official?.high ?? quote?.high)} cls="text-up" />
                <Cell k="最低" v={fmtPrice(official?.low ?? quote?.low)} cls="text-down" />
                <Cell k="昨收" v={fmtPrice(prevClose)} />
                <Cell k="成交量（張）" v={fmtInt(official?.volume ?? quote?.volume)} />
                {quote?.limit_up != null && <Cell k="漲停" v={fmtPrice(quote.limit_up)} cls="text-up" />}
                {quote?.limit_down != null && <Cell k="跌停" v={fmtPrice(quote.limit_down)} cls="text-down" />}
                <Cell k={official ? '資料' : '報價時間'} v={official ? `${fmtYmd(official.date)} 收盤` : (quote?.quote_time ?? '—')} />
              </div>
              {!official && quote && <OrderBook quote={quote} />}
            </>
          )}
          </>
          )}
        </div>
      </div>
    </div>
  );
}

function Cell({ k, v, cls = '' }: { k: string; v: string; cls?: string }) {
  return (
    <div>
      <p className="label">{k}</p>
      <p className={`num mt-0.5 ${cls}`}>{v}</p>
    </div>
  );
}

function TechTab({ chart, liveBar }: { chart: ReturnType<typeof useChartData>; liveBar: ReturnType<typeof buildLiveBar> }) {
  if (chart.loading) return <div className="card h-80 skeleton" />;
  if (chart.error) return <div className="card p-5 text-sm text-up">讀取失敗：{chart.error}</div>;
  if (!chart.data || chart.data.bars.length === 0)
    return <div className="card p-5 text-sm text-ink-soft">這檔還沒有歷史日 K,無法計算技術指標。請先回補資料。</div>;

  const last = chart.data.ind[chart.data.ind.length - 1];
  const f = (n: number | null | undefined, d = 2) => (n === null || n === undefined ? '—' : n.toFixed(d));

  return (
    <div className="space-y-5">
      {/* 先看圖，再看一列狀態標籤，詳細說明放在下面 */}
      <StockCharts data={chart.data} panes={['price', 'macd', 'kd', 'rsi']} showBollinger liveBar={liveBar} priceHeight={typeof window !== 'undefined' && window.innerWidth < 640 ? 340 : undefined} />
      <StatusStrip statuses={chart.data.statuses} moreLabel="看各指標說明 ↓" onMore={() => document.getElementById('status-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' })} />
      {chart.data.pendingDate && (
        <p className="rounded-md border border-warn-line bg-warn-soft px-3 py-2 text-xs text-ink-soft">
          {fmtYmd(chart.data.pendingDate)} 的收盤價已經進來，上面的指標狀態還是 {chart.data.statusDate ? fmtYmd(chart.data.statusDate) : '前一天'} 的，正在計算中（通常幾分鐘內完成）。
        </p>
      )}
      {last && (
        <div className="card grid grid-cols-2 gap-x-6 gap-y-3 p-5 text-sm sm:grid-cols-4">
          <Cell k="MA5 / MA10" v={`${f(last.ma5)} / ${f(last.ma10)}`} />
          <Cell k="MA20 / MA60" v={`${f(last.ma20)} / ${f(last.ma60)}`} />
          <Cell k="DIF / DEA" v={`${f(last.dif)} / ${f(last.dea)}`} />
          <Cell k="MACD 柱狀" v={f(last.macd_hist)} cls={trendColor(last.macd_hist)} />
          <Cell k="K / D" v={`${f(last.k, 1)} / ${f(last.d, 1)}`} />
          <Cell k="RSI(14)" v={f(last.rsi14, 1)} />
          <Cell k="布林上軌" v={f(last.bb_upper)} />
          <Cell k="布林下軌" v={f(last.bb_lower)} />
        </div>
      )}
      <StatusPanel id="status-detail" statuses={chart.data.statuses} date={chart.data.statusDate} pendingDate={chart.data.pendingDate} />
      <SignalCards signals={chart.data.signals.filter((s) => s.category === '技術面')} date={chart.data.signalDate} />
    </div>
  );
}

function PatternTabBody({ chart, liveBar }: { chart: ReturnType<typeof useChartData>; liveBar: ReturnType<typeof buildLiveBar> }) {
  if (chart.loading) return <div className="card h-80 skeleton" />;
  if (chart.error) return <div className="card p-5 text-sm text-up">讀取失敗：{chart.error}</div>;
  if (!chart.data || chart.data.bars.length < 30)
    return <div className="card p-5 text-sm text-ink-soft">這檔的歷史日 K 不足，無法判斷型態（至少需要約 30 個交易日）。</div>;
  return <PatternTab data={chart.data} liveBar={liveBar} />;
}

function ChipsTabBody({ chips, code }: { chips: ReturnType<typeof useChipData>; code: string }) {
  if (chips.loading) return <div className="card h-80 skeleton" />;
  if (chips.error) return <div className="card p-5 text-sm text-up">讀取失敗：{chips.error}</div>;
  if (!chips.data || !chips.data.summary)
    return (
      <div className="card p-5 text-sm text-ink-soft">
        這檔還沒有籌碼資料。三大法人約在收盤後 16:00 公布、融資融券約 21:30 公布，公布後會自動更新；上櫃股票目前尚未支援。
      </div>
    );
  return <ChipsTab data={chips.data} code={code} />;
}

function FundamentalsTabBody({ fund, industry }: { fund: ReturnType<typeof useFundamentalData>; industry: string | null }) {
  if (fund.loading) return <div className="card h-80 skeleton" />;
  if (fund.error) return <div className="card p-5 text-sm text-up">讀取失敗：{fund.error}</div>;
  if (!fund.data || (fund.data.series.length === 0 && fund.data.revenue.length === 0))
    return (
      <div className="card p-5 text-sm text-ink-soft">
        這檔還沒有基本面資料。本益比約在收盤後 17:30 公布、月營收每月 10 日前後公布，公布後會自動更新；上櫃股票目前尚未支援。
      </div>
    );
  return <FundamentalsTab data={fund.data} industry={industry} />;
}

function TrendTabBody({ chart }: { chart: ReturnType<typeof useChartData> }) {
  if (chart.loading) return <div className="card h-80 skeleton" />;
  if (chart.error) return <div className="card p-5 text-sm text-up">讀取失敗：{chart.error}</div>;
  if (!chart.data || chart.data.bars.length < 30)
    return <div className="card p-5 text-sm text-ink-soft">這檔的歷史日 K 不足，無法計算轉折與通道（至少需要約 30 個交易日）。</div>;
  return <TrendTab data={chart.data} />;
}

function ChartPatternTabBody({ chart }: { chart: ReturnType<typeof useChartData> }) {
  if (chart.loading) return <div className="card h-80 skeleton" />;
  if (chart.error) return <div className="card p-5 text-sm text-up">讀取失敗：{chart.error}</div>;
  if (!chart.data || chart.data.bars.length < 60)
    return <div className="card p-5 text-sm text-ink-soft">這檔的歷史日 K 不足，無法辨識價格形態（至少需要約 60 個交易日）。</div>;
  return <ChartPatternTab data={chart.data} />;
}
