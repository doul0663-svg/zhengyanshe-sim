'use client';

import { useMemo } from 'react';
import { MACRO_KINDS, US_INDEX_NOTE, US_INDICES, latestChange, parseMacroEventKey, rebase100, type MacroKind } from '@zys/shared';
import { fmtInt, trendColor } from '@/lib/format';
import { fmtUpdated, latestOf, useFreshness } from '@/lib/useFreshness';
import { useMacroSeries, type MacroSeriesKey } from '@/lib/useMacroSeries';
import { useMarketOverview, type MacroEvent } from '@/lib/useMarketOverview';
import { useUsIndices } from '@/lib/useUsIndices';
import { expectedUsDate } from '@/lib/expectedDate';
import { DataCard } from './DataCard';
import { TreasurySection } from './TreasurySection';
import { SeriesChart, type SeriesSpec } from './SeriesChart';

const LINE_COLORS: Record<string, string> = { spx: '#2f7fc1', sox: '#d63a3a', ixic: '#e08a1e', rut: '#8e44ad' };
const REF_ZERO = [{ value: 0, label: '0' }];
const num = (v: number, d = 2) => v.toLocaleString('zh-TW', { minimumFractionDigits: d, maximumFractionDigits: d });
const signed = (v: number, d = 2) => `${v >= 0 ? '+' : '−'}${num(Math.abs(v), d)}`;
const taipei = (iso: string) => new Date(iso).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false });

/**
 * 美國分頁:一份數據配一張圖。
 * 先是四大美股指數(各有最新收盤與日 K 圖,再加一張相對表現比較圖),接著是重大經濟數據(各有最新公布結果、下次公布時間與歷史走勢圖)。
 */
export function UsMarket() {
  return (
    <div className="space-y-6">
      <UsIndexSection />
      <TreasurySection />
      <EconSection />
    </div>
  );
}

// ───────────── 美股指數 ─────────────

function UsIndexSection() {
  const { data, error } = useUsIndices();
  const fresh = useFreshness();
  const updatedAt = latestOf(fresh.data, 'us_index_daily');

  const view = useMemo(() => {
    if (!data) return null;
    const cards = US_INDICES.map((i) => ({ ...i, bars: data[i.key], change: latestChange(data[i.key]) }));
    const common = data.spx.map((b) => b.date).filter((d) => US_INDICES.every((i) => data[i.key].some((b) => b.date === d)));
    const rel: SeriesSpec[] = US_INDICES.map((i) => {
      const by = new Map(data[i.key].map((b) => [b.date, b.close]));
      const v = rebase100(common.map((d) => by.get(d) ?? null));
      return { id: i.key, kind: 'line', label: i.name, color: LINE_COLORS[i.key]!, data: common.map((d, k) => ({ time: d, value: v[k] ?? null })) };
    });
    return { cards, rel, latestDate: data.spx.at(-1)?.date ?? null };
  }, [data]);

  return (
    <section id="us-idx" className="scroll-mt-20 space-y-3">
      <h2 className="text-lg font-bold">美股指數</h2>
      {error && <p className="text-sm text-warn">美股指數載入失敗：{error}</p>}
      {!view ? (
        <div className="sk-card" role="status" aria-label="載入中" />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:[&>*:last-child:nth-child(odd)]:col-span-2">
            {view.cards.map((c) => (
              <DataCard key={c.key} title={c.name} expectedDate={expectedUsDate()} dataDate={c.bars.at(-1)?.date ?? null} updatedAt={updatedAt} source="Yahoo Finance（非官方，僅供教學參考）">
                <div className="mb-2 flex items-baseline gap-3">
                  <span className={`num text-2xl font-medium ${trendColor(c.change?.change)}`}>{c.change ? num(c.change.close) : '—'}</span>
                  <span className={`num text-sm ${trendColor(c.change?.change)}`}>{c.change ? `${signed(c.change.change)}(${signed(c.change.pct)}%)` : ''}</span>
                </div>
                {c.bars.length > 0 ? (
                  <SeriesChart bare title={`${c.name} 日 K`} series={[{ id: c.key, kind: 'candle', label: '日 K（紅漲綠跌）', data: c.bars.map((b) => ({ time: b.date, open: b.open, high: b.high, low: b.low, close: b.close })) }]} height={210} />
                ) : (
                  <p className="text-sm text-ink-mute">尚無資料（每個美股交易日收盤後更新）</p>
                )}
              </DataCard>
            ))}
          </div>
          <DataCard title="四大美股指數相對表現（起點 = 100）" fold="closed" foldId="us-rel" expectedDate={expectedUsDate()} dataDate={view.latestDate} updatedAt={updatedAt} source="Yahoo Finance（非官方，僅供教學參考）" note="把四個指數的起點都換算成 100,方便比較同一段期間誰漲得多、誰跌得多；只呈現歷史走勢。">
            <SeriesChart bare title="四大美股指數相對表現" series={view.rel} height={230} />
          </DataCard>
          <details className="text-xs text-ink-mute">
            <summary className="cursor-pointer select-none">美股指數說明</summary>
            <p className="mt-1">{US_INDEX_NOTE}</p>
          </details>
        </>
      )}
    </section>
  );
}

// ───────────── 美國經濟數據 ─────────────

const ECON: { kind: MacroKind; title: string; series: MacroSeriesKey; chart: 'bar' | 'line'; zero?: boolean; note: string }[] = [
  { kind: 'nfp', title: '非農就業人數變動', series: 'nfp', chart: 'bar', zero: true, note: '當月就業人數減前一月，單位千人；BLS 之後會修正過去的數字，圖上為目前最新值。' },
  { kind: 'unrate', title: '失業率', series: 'unrate', chart: 'line', note: '失業人口占勞動力的比例。' },
  { kind: 'cpi_yoy', title: 'CPI 年增率', series: 'cpi_yoy', chart: 'line', note: '未季調 CPI 對去年同月的變動。' },
  { kind: 'cpi_core', title: '核心 CPI 年增率（不含食品與能源）', series: 'cpi_core', chart: 'line', note: '不含食品與能源的 CPI（未季調）對去年同月的變動，常用來觀察較不受價格波動影響的物價趨勢。' },
  { kind: 'fomc', title: 'FOMC 利率（聯邦資金利率目標區間上限）', series: 'fomc', chart: 'line', note: '每一點是一次會議的決策結果，取自聯準會聲明稿；例如區間 3.75–4.00% 顯示 4.00%。' },
];

const toTime = (ref: string) => (ref.length === 7 ? `${ref}-01` : ref);

function EconSection() {
  const ov = useMarketOverview();
  const ms = useMacroSeries();
  const fresh = useFreshness();
  const err = ov.error ?? ms.error;

  return (
    <section id="econ" className="scroll-mt-20 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <h2 className="text-lg font-bold">美國重大經濟數據</h2>
        <span className="text-xs text-ink-mute">公布時間為台北時間</span>
      </div>
      {err && <p className="text-sm text-warn">資料載入失敗：{err}</p>}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:[&>*:last-child:nth-child(odd)]:col-span-2">
        {ECON.map((e) => (
          <EconCard key={e.kind} def={e} events={ov.data?.events} series={ms.data?.series[e.series]} updatedAt={latestOf(fresh.data, 'macro_actuals') ?? ms.data?.updatedAt ?? null} loading={!ov.data || !ms.data} />
        ))}
      </div>
      <details className="text-xs text-ink-mute">
        <summary className="cursor-pointer select-none">經濟數據說明</summary>
        <p className="mt-1">
        「與前值比」只是實際值減前值的數字差，不代表利多或利空。非農單位為千人。市場共識預期值沒有可自動取得的免費公開來源，所以不提供。資料來源：美國勞工統計局（BLS）、聯準會。
        </p>
      </details>
    </section>
  );
}

const fmtVal = (v: number | null, unit: string | null, decimals: number) =>
  v === null ? '—' : `${decimals === 0 ? fmtInt(v) : v.toFixed(decimals)}${unit && unit !== '千人' ? unit : ''}`;

const diffText = (actual: number | null, previous: number | null, decimals: number) => {
  if (actual === null || previous === null) return '—';
  const d = actual - previous;
  if (Math.abs(d) < 10 ** -(decimals + 1)) return '持平';
  return `${d > 0 ? '+' : '−'}${decimals === 0 ? fmtInt(Math.abs(d)) : Math.abs(d).toFixed(decimals)}`;
};

function EconCard({ def, events, series, updatedAt, loading }: { def: (typeof ECON)[number]; events: MacroEvent[] | undefined; series: { ref: string; value: number }[] | undefined; updatedAt: string | null; loading: boolean }) {
  const info = MACRO_KINDS[def.kind];
  const mine = (events ?? []).filter((e) => parseMacroEventKey(e.event_key)?.kind === def.kind);
  const now = Date.now();
  const released = [...mine].filter((e) => e.actual !== null).sort((a, b) => b.release_at.localeCompare(a.release_at))[0];
  const next = mine.find((e) => e.actual === null && new Date(e.release_at).getTime() > now - 3_600_000);
  const refOf = (e: MacroEvent) => parseMacroEventKey(e.event_key)?.ref ?? '';
  const label = (e: MacroEvent) => (def.kind === 'fomc' ? '' : `${Number(refOf(e).slice(5))} 月數據`);

  const spec = useMemo<SeriesSpec | null>(() => {
    if (!series || series.length === 0) return null;
    const data = series.map((p) => ({ time: toTime(p.ref), value: p.value }));
    return def.chart === 'bar' ? { id: def.series, kind: 'bar', label: def.title, data } : { id: def.series, kind: 'line', label: def.title, color: '#2f7fc1', data };
  }, [series, def]);

  const dataDate = released ? new Date(released.release_at).toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' }) : (series?.at(-1)?.ref ?? null);

  return (
    <DataCard title={`★ ${def.title}`} dataDate={dataDate} updatedAt={updatedAt} note={def.note}>
      {loading ? (
        <div className="sk-card" role="status" aria-label="載入中" />
      ) : (
        <>
          <div className="mb-3 grid grid-cols-3 gap-3 text-sm">
            <div>
              <p className="label">最新公布{released ? `（${label(released) || taipei(released.release_at)}）` : ''}</p>
              <p className="num mt-0.5 text-xl font-medium">{released ? fmtVal(released.actual, info.unit, info.decimals) : '—'}</p>
              <p className="num text-xs text-ink-mute">{released ? taipei(released.release_at) : '近一個月沒有公布'}</p>
            </div>
            <div>
              <p className="label">前值 / 與前值比</p>
              <p className="num mt-0.5 text-lg">{released ? fmtVal(released.previous, info.unit, info.decimals) : '—'}</p>
              <p className="num text-xs text-ink-soft">{released ? diffText(released.actual, released.previous, info.decimals) : ''}</p>
            </div>
            <div>
              <p className="label">下次公布{next ? `（${label(next) || '決策'}）` : ''}</p>
              <p className="num mt-0.5 text-sm">{next ? taipei(next.release_at) : '—'}</p>
              <p className="num text-xs text-ink-mute">{next && next.previous !== null ? `前值 ${fmtVal(next.previous, info.unit, info.decimals)}` : ''}</p>
            </div>
          </div>
          {spec ? <SeriesChart bare title={def.title} series={[spec]} refLines={def.zero ? REF_ZERO : []} height={190} /> : <p className="text-sm text-ink-mute">尚無歷史資料</p>}
        </>
      )}
    </DataCard>
  );
}
