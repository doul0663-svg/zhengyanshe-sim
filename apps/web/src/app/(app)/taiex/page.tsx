'use client';

import dynamic from 'next/dynamic';
import { phonePriceHeight } from '@/lib/chartConfig';
import { useEffect, useMemo, useState } from 'react';
import { FlowsCard } from '@/components/FxFlowsSection';
import { MarketMarginCard } from '@/components/MarketMarginCard';
import { SeriesChart, type SeriesSpec } from '@/components/SeriesChart';
import { StatusStrip } from '@/components/StatusPanel';
import { BIG_PRICE_CLASS, BigPrice, ChangeLine } from '@/components/PriceDisplay';
import { fmtPct, fmtPrice, fmtSigned, fmtYmd, trendColor } from '@/lib/format';
import { INDEX_KIND_LABEL, useIndexChart, type IndexKind } from '@/lib/useIndexChart';

const StockCharts = dynamic(() => import('@/components/StockCharts').then((m) => m.StockCharts), {
  ssr: false,
  loading: () => <div className="card h-80 skeleton" />,
});

type Mode = IndexKind | 'compare';
const MODES: { key: Mode; label: string; short: string }[] = [
  { key: 'spot', label: '加權指數', short: '加權指數' },
  { key: 'futures', label: '台指期（日夜盤合併）', short: '台指期' },
  { key: 'compare', label: '比較（基差）', short: '比較' },
];
const STORE = 'zys-taiex-mode';

/** 台指專頁:現貨(加權指數)、期貨(台指期近月日盤/夜盤)與兩者比較;K 線與指標和個股同一套。 */
export default function TaiexPage() {
  const [mode, setMode] = useState<Mode>('spot');
  useEffect(() => {
    try {
      const v = localStorage.getItem(STORE);
      if (v === 'spot' || v === 'futures' || v === 'compare') setMode(v);
    } catch {
      /* 沒有儲存空間就用預設 */
    }
  }, []);
  const pick = (m: Mode) => {
    setMode(m);
    try {
      localStorage.setItem(STORE, m);
    } catch {
      /* ignore */
    }
  };

  const kind: IndexKind = mode === 'compare' ? 'spot' : mode;
  const main = useIndexChart(kind);
  const spot = useIndexChart('spot');
  const fut = useIndexChart('futures');
  const bars = main.data?.bars ?? [];
  const last = bars.at(-1);
  const prev = bars.at(-2);
  const change = last && prev ? last.close - prev.close : null;
  const pct = change !== null && prev ? (change / prev.close) * 100 : null;

  // 比較:同一個日期的 台指期收盤 − 現貨收盤(基差),近 60 個共同交易日
  const compare = useMemo(() => {
    if (!spot.data || !fut.data) return null;
    const s = new Map(spot.data.bars.map((b) => [b.date, b.close]));
    const rows = fut.data.bars.filter((b) => s.has(b.date)).slice(-60).map((b) => ({ date: b.date, fut: b.close, spot: s.get(b.date)!, basis: b.close - s.get(b.date)! }));
    if (rows.length === 0) return null;
    const lines: SeriesSpec[] = [
      { id: 'spot', kind: 'line', label: '加權指數', color: '#3b4a63', data: rows.map((r) => ({ time: r.date, value: r.spot })) },
      { id: 'fut', kind: 'line', label: '台指期', color: '#c2410c', data: rows.map((r) => ({ time: r.date, value: r.fut })) },
    ];
    const basis: SeriesSpec = { id: 'basis', kind: 'bar', label: '基差（點）', data: rows.map((r) => ({ time: r.date, value: Math.round(r.basis * 100) / 100 })) };
    return { lines, basis, last: rows[rows.length - 1]! };
  }, [spot.data, fut.data]);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-ink-mute">台灣指數：加權指數（現貨）與台指期</p>
          <h1 className="text-3xl font-bold">{mode === 'compare' ? '現貨與期貨比較' : INDEX_KIND_LABEL[kind]}</h1>
        </div>
        {mode !== 'compare' && last && (
          <div className="text-left sm:text-right">
            <p className={`${BIG_PRICE_CLASS} ${trendColor(change)}`} style={{ letterSpacing: 0 }}>
              <BigPrice value={last.close} />
            </p>
            <div className="mt-1.5 flex flex-wrap items-baseline gap-x-3 sm:justify-end">
              <ChangeLine change={change} pct={pct} />
              <span className="text-caption text-ink-mute">{fmtYmd(last.date)} 收盤</span>
            </div>
          </div>
        )}
      </header>

      <div className="segmented flex w-full sm:inline-flex sm:w-auto" role="tablist" aria-label="現貨與期貨">
        {MODES.map((m) => (
          <button key={m.key} role="tab" aria-selected={mode === m.key} onClick={() => pick(m.key)} className="flex-1 whitespace-nowrap px-2 sm:flex-none sm:px-6">
            <span className="sm:hidden">{m.short}</span>
            <span className="hidden sm:inline">{m.label}</span>
          </button>
        ))}
      </div>

      {mode === 'compare' ? (
        !compare ? (
          <div className="card p-5 text-sm text-ink-soft">{spot.loading || fut.loading ? '載入中…' : '目前沒有可比較的資料。'}</div>
        ) : (
          <div className="space-y-4">
            <section className="card p-5 sm:p-6">
              <p className="text-body-sm text-ink-mute">最新共同交易日 {fmtYmd(compare.last.date)}</p>
              <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                <div><p className="label">現貨</p><p className="num text-xl font-medium">{fmtPrice(compare.last.spot)}</p></div>
                <div><p className="label">台指期</p><p className="num text-xl font-medium">{fmtPrice(compare.last.fut)}</p></div>
                <div className="col-span-2 sm:col-span-1"><p className="label">基差</p><p className={`num text-xl font-medium ${trendColor(compare.last.basis)}`}>{fmtSigned(compare.last.basis)}</p></div>
              </div>
              <p className="mt-3 text-body leading-7 text-ink-soft">基差 = 期貨收盤減現貨收盤。期貨高於現貨（正基差）通常反映市場偏樂觀或有資金成本，低於現貨（逆價差）常見於市場偏悲觀或避險需求升高；越接近到期日，兩者越會收斂。這只是描述兩者的差距，不預測後續走勢。</p>
            </section>
            <SeriesChart title="加權指數與台指期收盤" series={compare.lines} height={300} />
            <SeriesChart title="基差（台指期 − 加權指數）" series={[compare.basis]} height={220} tight note="基差＝台指期收盤 − 加權指數收盤。紅色是期貨比現貨高，綠色是期貨比現貨低。" />
          </div>
        )
      ) : main.loading ? (
        <div className="card h-96 skeleton" />
      ) : main.error ? (
        <div className="card p-5 text-sm text-up">讀取失敗：{main.error}</div>
      ) : !main.data ? (
        <div className="card p-5 text-sm text-ink-soft">目前沒有這個項目的資料。</div>
      ) : (
        <div className="space-y-4">
          <StockCharts data={main.data} panes={['price', 'macd', 'kd', 'rsi']} showBollinger priceHeight={phonePriceHeight()} />
          <StatusStrip statuses={main.data.statuses} />
          {kind !== 'spot' && <p className="text-body-sm leading-5 text-ink-mute">台指期（TX）連續近月，把夜盤（前一天 15:00 起到當天 05:00）與日盤（08:45–13:45）合成一個交易日：開盤取夜盤開盤、收盤取日盤收盤、高低取兩者極值、成交量相加。夜盤收盤（凌晨 05:00）後就會更新，所以週五晚上的夜盤會在週六早上出現，並標在下週一：週末最右邊那根只有夜盤的 K 棒，等週一日盤開盤、收盤後會自動補齊。沒有盤中即時報價；換月時價格可能出現落差。</p>}
          {kind === 'spot' && <p className="text-body-sm leading-5 text-ink-mute">加權指數沒有成交量柱（指數本身無成交股數）；市場成交金額請看總體經濟頁的熱力圖。</p>}
        </div>
      )}

      <h2 className="pt-2 text-h2">台指籌碼</h2>
      <FlowsCard />
      <MarketMarginCard />
      <p className="text-body-sm leading-5 text-ink-mute">期貨三大法人未平倉、選擇權 Put/Call Ratio 在「總體經濟 › 台股」。以上資料來自證交所與期交所公開資料。</p>
    </div>
  );
}
