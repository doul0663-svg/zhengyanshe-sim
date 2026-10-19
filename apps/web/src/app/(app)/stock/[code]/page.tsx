'use client';

import dynamic from 'next/dynamic';
import { use, useEffect, useMemo, useState } from 'react';
import { OrderBook } from '@/components/OrderBook';
import { OrderPanel } from '@/components/OrderPanel';
import { OrdersTable } from '@/components/OrdersTable';
import { ChartPatternTab } from '@/components/ChartPatternTab';
import { ChipsTab } from '@/components/ChipsTab';
import { CompanyProfileTab } from '@/components/CompanyProfileTab';
import { FundamentalsTab } from '@/components/FundamentalsTab';
import { PatternTab } from '@/components/PatternTab';
import { SignalCards } from '@/components/SignalCards';
import { TrendTab } from '@/components/TrendTab';
import { StatusPanel, StatusStrip } from '@/components/StatusPanel';
import { fmtInt, fmtPct, fmtPrice, fmtSigned, trendColor } from '@/lib/format';
import { isStale, useAccount, useOrders, usePositions, useQuotes } from '@/lib/hooks';
import { supabase } from '@/lib/supabase/client';
import { useChartData } from '@/lib/useChartData';
import { fetchAllRows } from '@/lib/fetchAll';
import { useIndexBars } from '@/lib/useIndexBars';
import { fmtUpdated, latestOf, useFreshness } from '@/lib/useFreshness';
import { COMPARE_NOTE, alignIndexClose, buildLiveBar, isAfterClose, isWeekend, periodCompare, taipeiParts } from '@zys/shared';
import { useChipData } from '@/lib/useChipData';
import { useCompanyProfile } from '@/lib/useCompanyProfile';
import { useFundamentalData } from '@/lib/useFundamentalData';

const StockCharts = dynamic(() => import('@/components/StockCharts').then((m) => m.StockCharts), {
  ssr: false,
  loading: () => <div className="card h-80 animate-pulse bg-paper" />,
});

interface StockInfo {
  code: string;
  name: string;
  market: string;
  industry: string | null;
  is_etf: boolean;
  is_active: boolean;
}

const TABS = ['報價', '技術面', '型態', '價格形態', '轉折與通道', '籌碼面', '基本面', '公司概況', '新聞', 'AI 分析'];
const ENABLED = new Set(['報價', '技術面', '型態', '價格形態', '轉折與通道', '籌碼面', '基本面', '公司概況']);

export default function StockPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const [info, setInfo] = useState<StockInfo | null | undefined>();
  const [tab, setTab] = useState('報價');
  const chart = useChartData(code);
  const chips = useChipData(code);
  const fund = useFundamentalData(code);
  const profile = useCompanyProfile(code);
  const [knownCodes, setKnownCodes] = useState<Set<string>>(new Set());
  const acct = useAccount();
  const positions = usePositions(acct.accountId);
  const orders = useOrders(acct.accountId, { code, limit: 20 });
  const quotes = useQuotes([code]);
  const quote = quotes.data?.get(code);
  // 盤中用即時報價組出「今天這根」K 棒,讓最新一根 K 線跟著報價跳動;收盤後被正式日 K 取代
  const lastBarDate = chart.data?.bars[chart.data.bars.length - 1]?.date ?? null;
  // 收盤後(13:31 起)今天的 K 棒已經是最終的,型態判斷不用等官方日 K(官方資料常常很晚才出來);盤中則仍以正式 K 棒為準,避免型態一直閃爍
  const nowParts = taipeiParts();
  const closedToday = !isWeekend(nowParts) && isAfterClose(nowParts);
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

  if (info === undefined) return <p className="text-ink-faint">載入中…</p>;
  if (info === null || !info.is_active)
    return (
      <div className="card p-6">
        <h1 className="text-xl font-bold">找不到這檔股票</h1>
        <p className="mt-2 text-sm text-ink-soft">代號 {code} 不在社團開放的股票清單內。可請幹部在後台新增。</p>
      </div>
    );

  const price = quote?.price ?? null;
  const change = price !== null && quote?.prev_close ? price - quote.prev_close : null;
  const pct = change !== null && quote?.prev_close ? (change / quote.prev_close) * 100 : null;
  const held = positions.data?.find((p) => p.code === code)?.quantity ?? 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="label">
            {info.market === 'tse' ? '上市' : '上櫃'}
            {info.industry ? ` · ${info.industry}` : ''}
            {info.is_etf ? ' · ETF' : ''}
          </p>
          <h1 className="text-3xl font-bold">
            {info.name} <span className="num text-xl font-normal text-ink-faint">{info.code}</span>
          </h1>
        </div>
        <div className="text-right">
          <p className={`num text-4xl font-medium ${trendColor(change)}`}>{fmtPrice(price)}</p>
          <p className={`num text-sm ${trendColor(change)}`}>
            {fmtSigned(change)} ({fmtPct(pct)})
          </p>
        </div>
      </div>

      <nav className="flex gap-1 overflow-x-auto border-b border-line text-sm" aria-label="個股分頁">
        {TABS.map((t) =>
          ENABLED.has(t) ? (
            <button
              key={t}
              onClick={() => setTab(t)}
              aria-current={tab === t ? 'page' : undefined}
              className={`whitespace-nowrap px-3 py-2 ${tab === t ? 'border-b-2 border-brand font-medium text-brand' : 'text-ink-soft hover:text-ink'}`}
            >
              {t}
            </button>
          ) : (
            <span key={t} title="之後的階段開放" className="cursor-not-allowed whitespace-nowrap px-3 py-2 text-ink-faint/60">
              {t}
            </span>
          ),
        )}
      </nav>

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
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
            <ChipsTabBody chips={chips} />
          ) : tab === '基本面' ? (
            <FundamentalsTabBody fund={fund} industry={info.industry} />
          ) : tab === '公司概況' ? (
            <CompanyProfileTab state={profile} knownCodes={knownCodes} industry={info.industry} />
          ) : (
          <>
          {chart.data && chart.data.bars.length > 0 && <StockCharts data={chart.data} panes={['price']} liveBar={liveBar} />}
          {chart.data && <StatusStrip statuses={chart.data.statuses} onMore={() => setTab('技術面')} />}
          {chart.data && chart.data.bars.length === 0 && !chart.loading && (
            <div className="card p-5 text-sm text-ink-soft">這檔還沒有歷史日 K,K 線圖需要先回補資料。</div>
          )}
          {!quote ? (
            <div className="card p-6 text-sm text-ink-soft">
              尚無這檔股票的報價。盤中(09:00–13:30)開啟本頁後,約幾秒內會開始更新;非盤中時間可能沒有資料。
            </div>
          ) : (
            <>
              {isStale(quote) && (
                <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
                  報價更新延遲:最後更新 {quote.quote_time ?? '—'}。若現在是盤中,請稍候或重新整理。
                </p>
              )}
              <div className="card grid grid-cols-2 gap-x-6 gap-y-3 p-5 text-sm sm:grid-cols-4">
                <Cell k="開盤" v={fmtPrice(quote.open)} />
                <Cell k="最高" v={fmtPrice(quote.high)} cls="text-up" />
                <Cell k="最低" v={fmtPrice(quote.low)} cls="text-down" />
                <Cell k="昨收" v={fmtPrice(quote.prev_close)} />
                <Cell k="成交量(張)" v={fmtInt(quote.volume)} />
                <Cell k="漲停" v={fmtPrice(quote.limit_up)} cls="text-up" />
                <Cell k="跌停" v={fmtPrice(quote.limit_down)} cls="text-down" />
                <Cell k="報價時間" v={quote.quote_time ?? '—'} />
              </div>
              <OrderBook quote={quote} />
            </>
          )}
          </>
          )}

          <section className="card p-5">
            <h2 className="mb-3 text-lg font-bold">這檔的委託</h2>
            {orders.data && orders.data.length > 0 ? (
              <OrdersTable orders={orders.data} showReason onChanged={orders.reload} />
            ) : (
              <p className="text-sm text-ink-soft">還沒有這檔的委託。</p>
            )}
          </section>
        </div>

        <aside className="lg:sticky lg:top-20 lg:self-start">
          <OrderPanel
            code={code}
            isEtf={info.is_etf}
            quote={quote}
            accountId={acct.accountId}
            cash={acct.cash ?? 0}
            heldQty={held}
            onPlaced={() => {
              orders.reload();
              acct.reloadCash();
            }}
          />
          {acct.season?.strict_matching && (
            <p className="mt-2 text-xs text-ink-faint">本賽季使用嚴格撮合:價格需穿過限價才成交,僅碰到不算。</p>
          )}
        </aside>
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

const COMPARE_KEY = 'zys-compare-index';

/** 個股與大盤(加權指數)比較:開關、近 5/20/60 日報酬對照。開關狀態記在瀏覽器(讀不到就用預設關閉)。 */
function useCompare(chart: ReturnType<typeof useChartData>) {
  const idx = useIndexBars();
  const [on, setOn] = useState(false);
  useEffect(() => {
    try {
      setOn(localStorage.getItem(COMPARE_KEY) === '1');
    } catch {}
  }, []);
  const toggle = (v: boolean) => {
    setOn(v);
    try {
      localStorage.setItem(COMPARE_KEY, v ? '1' : '0');
    } catch {}
  };
  const bars = chart.data?.bars;
  const indexClose = useMemo(() => (on && bars && idx.data && idx.data.length > 0 ? alignIndexClose(bars.map((b) => b.date), idx.data) : null), [on, bars, idx.data]);
  const closes = useMemo(() => (bars ? bars.map((b) => b.close as number | null) : []), [bars]);
  const periods = useMemo(() => (indexClose ? [5, 20, 60].map((n) => periodCompare(closes, indexClose, n)) : []), [indexClose, closes]);
  const lastIndexDate = idx.data && idx.data.length > 0 ? idx.data[idx.data.length - 1]!.date : null;
  return { on, toggle, indexClose, periods, lastIndexDate, loaded: idx.data !== null, missing: idx.data !== null && idx.data.length === 0, error: idx.error };
}

const sp = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}%`;

function ComparePanel({ cmp }: { cmp: ReturnType<typeof useCompare> }) {
  const fresh = useFreshness();
  const indexUpdated = fmtUpdated(latestOf(fresh.data, 'index_daily'));
  return (
    <div className="card space-y-3 p-4">
      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <input type="checkbox" checked={cmp.on} onChange={(e) => cmp.toggle(e.target.checked)} className="h-4 w-4" />
        <span className="font-medium">疊加加權指數(大盤)比較</span>
        <span className="text-xs text-ink-faint">價格圖左側刻度顯示大盤線,並多一張「相對大盤」副圖</span>
      </label>
      {cmp.on && cmp.missing && <p className="text-sm text-amber-700">大盤資料還沒載入(尚未回補加權指數歷史),請稍後再試。</p>}
      {cmp.on && cmp.error && <p className="text-sm text-amber-700">大盤資料讀取失敗:{cmp.error}</p>}
      {cmp.on && cmp.indexClose && (
        <>
          <div className="grid grid-cols-3 gap-3 text-sm">
            {[5, 20, 60].map((n, i) => {
              const p = cmp.periods[i];
              return (
                <div key={n}>
                  <p className="label">近 {n} 個交易日</p>
                  {p ? (
                    <>
                      <p className="num">
                        個股 <span className={trendColor(p.stockPct)}>{sp(p.stockPct)}</span>
                      </p>
                      <p className="num">
                        大盤 <span className={trendColor(p.indexPct)}>{sp(p.indexPct)}</span>
                      </p>
                      <p className="num text-xs text-ink-soft">個股相對大盤 {p.diff >= 0 ? '+' : '−'}{Math.abs(p.diff).toFixed(2)} 個百分點</p>
                    </>
                  ) : (
                    <p className="text-xs text-ink-faint">資料不足</p>
                  )}
                </div>
              );
            })}
          </div>
          <p className="text-xs text-ink-faint">大盤(加權指數)資料日 {cmp.lastIndexDate ?? '—'}{indexUpdated ? ` · 更新於 ${indexUpdated}` : ''} · 資料來源:臺灣證券交易所</p>
          <p className="text-xs text-ink-faint">{COMPARE_NOTE}</p>
        </>
      )}
    </div>
  );
}

function TechTab({ chart, liveBar }: { chart: ReturnType<typeof useChartData>; liveBar: ReturnType<typeof buildLiveBar> }) {
  const cmp = useCompare(chart);
  if (chart.loading) return <div className="card h-80 animate-pulse bg-paper" />;
  if (chart.error) return <div className="card p-5 text-sm text-up">讀取失敗:{chart.error}</div>;
  if (!chart.data || chart.data.bars.length === 0)
    return <div className="card p-5 text-sm text-ink-soft">這檔還沒有歷史日 K,無法計算技術指標。請先回補資料。</div>;

  const last = chart.data.ind[chart.data.ind.length - 1];
  const f = (n: number | null | undefined, d = 2) => (n === null || n === undefined ? '—' : n.toFixed(d));

  return (
    <div className="space-y-5">
      <StatusPanel statuses={chart.data.statuses} date={chart.data.bars[chart.data.bars.length - 1]?.date ?? null} />
      <ComparePanel cmp={cmp} />
      <StockCharts data={chart.data} panes={cmp.indexClose ? ['price', 'rel', 'macd', 'kd', 'rsi'] : ['price', 'macd', 'kd', 'rsi']} showBollinger indexClose={cmp.indexClose} liveBar={liveBar} />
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
      <SignalCards signals={chart.data.signals.filter((s) => s.category === '技術面')} date={chart.data.signalDate} />
    </div>
  );
}

function PatternTabBody({ chart, liveBar }: { chart: ReturnType<typeof useChartData>; liveBar: ReturnType<typeof buildLiveBar> }) {
  if (chart.loading) return <div className="card h-80 animate-pulse bg-paper" />;
  if (chart.error) return <div className="card p-5 text-sm text-up">讀取失敗:{chart.error}</div>;
  if (!chart.data || chart.data.bars.length < 30)
    return <div className="card p-5 text-sm text-ink-soft">這檔的歷史日 K 不足,無法判斷型態(至少需要約 30 個交易日)。</div>;
  return <PatternTab data={chart.data} liveBar={liveBar} />;
}

function ChipsTabBody({ chips }: { chips: ReturnType<typeof useChipData> }) {
  if (chips.loading) return <div className="card h-80 animate-pulse bg-paper" />;
  if (chips.error) return <div className="card p-5 text-sm text-up">讀取失敗:{chips.error}</div>;
  if (!chips.data || !chips.data.summary)
    return (
      <div className="card p-5 text-sm text-ink-soft">
        這檔還沒有籌碼資料。三大法人約在收盤後 16:00 公布、融資融券約 21:30 公布,公布後會自動更新;上櫃股票目前尚未支援。
      </div>
    );
  return <ChipsTab data={chips.data} />;
}

function FundamentalsTabBody({ fund, industry }: { fund: ReturnType<typeof useFundamentalData>; industry: string | null }) {
  if (fund.loading) return <div className="card h-80 animate-pulse bg-paper" />;
  if (fund.error) return <div className="card p-5 text-sm text-up">讀取失敗:{fund.error}</div>;
  if (!fund.data || (fund.data.series.length === 0 && fund.data.revenue.length === 0))
    return (
      <div className="card p-5 text-sm text-ink-soft">
        這檔還沒有基本面資料。本益比約在收盤後 17:30 公布、月營收每月 10 日前後公布,公布後會自動更新;上櫃股票目前尚未支援。
      </div>
    );
  return <FundamentalsTab data={fund.data} industry={industry} />;
}

function TrendTabBody({ chart }: { chart: ReturnType<typeof useChartData> }) {
  if (chart.loading) return <div className="card h-80 animate-pulse bg-paper" />;
  if (chart.error) return <div className="card p-5 text-sm text-up">讀取失敗:{chart.error}</div>;
  if (!chart.data || chart.data.bars.length < 30)
    return <div className="card p-5 text-sm text-ink-soft">這檔的歷史日 K 不足,無法計算轉折與通道(至少需要約 30 個交易日)。</div>;
  return <TrendTab data={chart.data} />;
}

function ChartPatternTabBody({ chart }: { chart: ReturnType<typeof useChartData> }) {
  if (chart.loading) return <div className="card h-80 animate-pulse bg-paper" />;
  if (chart.error) return <div className="card p-5 text-sm text-up">讀取失敗:{chart.error}</div>;
  if (!chart.data || chart.data.bars.length < 60)
    return <div className="card p-5 text-sm text-ink-soft">這檔的歷史日 K 不足,無法辨識價格形態(至少需要約 60 個交易日)。</div>;
  return <ChartPatternTab data={chart.data} />;
}
