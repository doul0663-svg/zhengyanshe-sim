'use client';

import { useMemo } from 'react';
import { PCR_NOTE } from '@zys/shared';
import { fmtInt, fmtSigned, fmtYmd, trendColor } from '@/lib/format';
import { latestOf, useFreshness } from '@/lib/useFreshness';
import { useMarketHistory, type MarketHistory } from '@/lib/useMarketHistory';
import { useMarketOverview, type FuturesRow, type InstRow, type MarketOverviewData } from '@/lib/useMarketOverview';
import { expectedTwDate } from '@/lib/expectedDate';
import { DataCard } from './DataCard';
import { FlowsCard, FxCard } from './FxFlowsSection';
import { MarketHeatmap } from './MarketHeatmap';
import { SeriesChart, type SeriesSpec } from './SeriesChart';

const COLORS = { night: '#7c4dcc', pcrVol: '#2f7fc1', pcrOi: '#e08a1e', foreign: '#2f7fc1', trust: '#e08a1e', dealer: '#8e44ad' };
const REF_PCR = [{ value: 1, label: '1.0' }];
const REF_ZERO = [{ value: 0, label: '0' }];
const INVESTOR_LABEL: Record<InstRow['investor'], string> = { foreign: '外資', trust: '投信', dealer: '自營商' };
const TAIFEX = '臺灣期貨交易所';

/**
 * 台股分頁:一份數據配一張圖。每張卡片有最新數字、走勢圖、資料日與最後更新時間。
 * 卡片依序為:台指期日夜盤、Put/Call Ratio、三大法人期貨未平倉、全市場資金流向熱力圖。
 */
export function TaiwanMarket() {
  const ov = useMarketOverview();
  const hist = useMarketHistory();
  const fresh = useFreshness();
  const updated = latestOf(fresh.data, 'futures_daily');
  const err = ov.error ?? hist.error;

  return (
    <div className="space-y-4">
      {err && <p className="text-sm text-warn">資料載入失敗：{err}</p>}
      <MarketHeatmap />
      <FuturesCard ov={ov.data} hist={hist.data} updatedAt={updated} />
      <PcrCard ov={ov.data} hist={hist.data} updatedAt={updated} />
      <InstCard ov={ov.data} hist={hist.data} updatedAt={updated} />
      <FlowsCard />
      <FxCard />
    </div>
  );
}

type Props = { ov: MarketOverviewData | undefined; hist: MarketHistory | undefined; updatedAt: string | null };

function Loading() {
  return <div className="sk-card" role="status" aria-label="載入中" />;
}

// ───────────── 台指期日夜盤 ─────────────

function FuturesCard({ ov, hist, updatedAt }: Props) {
  const days = ov ? [...new Set(ov.futures.filter((r) => r.session === 'day').map((r) => r.trade_date))].sort().reverse() : [];
  const latest = days[0] ?? null;

  const series = useMemo<SeriesSpec[] | null>(() => {
    if (!hist) return null;
    const day = hist.futures.filter((r) => r.session === 'day' && r.open != null && r.high != null && r.low != null && r.close != null);
    const night = hist.futures.filter((r) => r.session === 'night' && r.close != null);
    if (day.length === 0) return null;
    return [
      { id: 'day', kind: 'candle', label: '日盤 K 線（紅漲綠跌）', data: day.map((r) => ({ time: r.trade_date, open: r.open!, high: r.high!, low: r.low!, close: r.close! })) },
      { id: 'night', kind: 'line', label: '夜盤收盤', color: COLORS.night, data: night.map((r) => ({ time: r.trade_date, value: r.close })) },
    ];
  }, [hist]);

  return (
    <DataCard title="台指期（近月）日夜盤" fold="open" foldId="fut" summary={(() => { const d = ov?.futures.find((r) => r.trade_date === latest && r.session === "day"); const n = ov?.futures.filter((r) => r.session === "night").sort((a, b) => b.trade_date.localeCompare(a.trade_date))[0]; return d?.close != null ? <>日盤 <b className="num text-body font-medium text-ink">{fmtInt(d.close)}</b>{n?.close != null && <><br />夜盤 <b className="num text-body font-medium text-ink">{fmtInt(n.close)}</b></>}</> : undefined; })()} expectedDate={expectedTwDate()} dataDate={latest} updatedAt={updatedAt} source={TAIFEX} note="期交所把夜盤算在「下一個交易日」：標 10/17 的夜盤，是 10/16 下午 15:00 開盤、10/17 凌晨 05:00 收盤；所以週五晚上的夜盤，會標在下週一。夜盤收盤後（凌晨 05:00 起）期交所才公布，因此週末也看得到週五夜盤。">
      {!ov ? <Loading /> : <FuturesBody futures={ov.futures} latest={latest} days={days} series={series} />}
    </DataCard>
  );
}

function FuturesBody({ futures, latest, days, series }: { futures: FuturesRow[]; latest: string | null; days: string[]; series: SeriesSpec[] | null }) {
  // 夜盤的日期是「它所屬的交易日」:標 D 日的夜盤,是 D 日日盤開盤前一晚(D-1 下午 15:00 到 D 凌晨 05:00)
  const night = futures.find((r) => r.trade_date === latest && r.session === 'night');
  const newNight = latest ? futures.filter((r) => r.session === 'night' && r.trade_date > latest).sort((x, y) => y.trade_date.localeCompare(x.trade_date))[0] : undefined;
  const day = futures.find((r) => r.trade_date === latest && r.session === 'day');
  const prevDay = futures.find((r) => r.trade_date === days[1] && r.session === 'day');
  const dayChg = day?.close != null && prevDay?.close != null ? day.close - prevDay.close : null;
  const nightChg = night?.close != null && prevDay?.close != null ? night.close - prevDay.close : null;
  const newNightChg = newNight?.close != null && day?.close != null ? newNight.close - day.close : null;
  return (
    <div className="grid gap-4 md:grid-cols-[17rem_1fr]">
      <dl className="space-y-4 text-sm">
        {newNight && <Session label={`最新夜盤（算在 ${fmtYmd(newNight.trade_date)} 交易日，日盤尚未開盤）`} row={newNight} change={newNightChg} changeNote="較最近一個日盤收盤" />}
        <Session label="日盤 08:45–13:45" row={day} change={dayChg} changeNote="較前一日日盤" />
        <Session label="夜盤 15:00–次日 05:00（這天日盤開盤前一晚）" row={night} change={nightChg} changeNote="較前一日日盤收盤" />
      </dl>
      {series ? <SeriesChart bare title="台指期近月 日盤 K 線與夜盤收盤" series={series} height={230} /> : <p className="text-sm text-ink-mute">尚無歷史資料</p>}
    </div>
  );
}

function Session({ label, row, change, changeNote }: { label: string; row?: FuturesRow; change: number | null; changeNote: string }) {
  return (
    <div>
      <dt className="label">{label}</dt>
      <dd className={`num mt-0.5 text-2xl font-medium ${trendColor(change)}`}>{row?.close != null ? fmtInt(row.close) : '—'}</dd>
      <dd className={`num text-xs ${trendColor(change)}`}>{change !== null ? `${fmtSigned(change, 0)}(${changeNote})` : ''}</dd>
      {row && (
        <dd className="num mt-1 text-xs text-ink-mute">
          高 {fmtInt(row.high)} / 低 {fmtInt(row.low)} · 量 {fmtInt(row.volume)}
        </dd>
      )}
    </div>
  );
}

// ───────────── Put/Call Ratio ─────────────

function PcrCard({ ov, hist, updatedAt }: Props) {
  const pcr = ov?.pcr ?? [];
  const last = pcr[0];
  const prev = pcr[1];
  const avg5 = pcr.length >= 5 ? pcr.slice(0, 5).reduce((s, r) => s + (r.pcr_volume ?? 0), 0) / 5 : null;

  const series = useMemo<SeriesSpec[] | null>(() => {
    if (!hist || hist.pcr.length === 0) return null;
    return [
      { id: 'pcrVol', kind: 'line', label: '成交量比', color: COLORS.pcrVol, data: hist.pcr.map((r) => ({ time: r.trade_date, value: r.pcr_volume })) },
      { id: 'pcrOi', kind: 'line', label: '未平倉比', color: COLORS.pcrOi, data: hist.pcr.map((r) => ({ time: r.trade_date, value: r.pcr_oi })) },
    ];
  }, [hist]);

  return (
    <DataCard title="選擇權 Put/Call Ratio" fold="closed" foldId="pcr" summary={last ? <><b className="num text-body font-medium text-ink">{last.pcr_volume != null ? last.pcr_volume.toFixed(2) : "—"}</b><br />未平倉比 {last.pcr_oi != null ? last.pcr_oi.toFixed(2) : "—"}</> : undefined} expectedDate={expectedTwDate()} dataDate={last?.trade_date ?? null} updatedAt={updatedAt} source={TAIFEX} note={PCR_NOTE}>
      {!ov ? (
        <Loading />
      ) : (
        <div className="grid gap-4 md:grid-cols-[17rem_1fr]">
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="label">成交量比</dt>
              <dd className="num mt-0.5 text-2xl font-medium">{last?.pcr_volume?.toFixed(2) ?? '—'}</dd>
              <dd className="num text-xs text-ink-mute">前一日 {prev?.pcr_volume?.toFixed(2) ?? '—'}</dd>
            </div>
            <div>
              <dt className="label">未平倉比</dt>
              <dd className="num mt-0.5 text-2xl font-medium">{last?.pcr_oi?.toFixed(2) ?? '—'}</dd>
              <dd className="num text-xs text-ink-mute">前一日 {prev?.pcr_oi?.toFixed(2) ?? '—'}</dd>
            </div>
            <div>
              <dt className="label">近 5 日成交量比平均</dt>
              <dd className="num mt-0.5 text-lg font-medium">{avg5 !== null ? avg5.toFixed(2) : '—'}</dd>
            </div>
          </dl>
          {series ? <SeriesChart bare title="選擇權 Put/Call Ratio" series={series} refLines={REF_PCR} height={230} /> : <p className="text-sm text-ink-mute">尚無歷史資料</p>}
        </div>
      )}
    </DataCard>
  );
}

// ───────────── 三大法人期貨未平倉 ─────────────

function InstCard({ ov, hist, updatedAt }: Props) {
  const instDate = ov?.inst[0]?.trade_date ?? null;
  const inst = ov ? ov.inst.filter((r) => r.trade_date === instDate) : [];

  const series = useMemo<SeriesSpec[] | null>(() => {
    if (!hist || hist.inst.length === 0) return null;
    return (['foreign', 'trust', 'dealer'] as const).map(
      (k): SeriesSpec => ({
        id: k,
        kind: 'line',
        label: INVESTOR_LABEL[k],
        color: COLORS[k],
        data: hist.inst.filter((r) => r.investor === k).map((r) => ({ time: r.trade_date, value: r.net_oi })),
      }),
    );
  }, [hist]);

  return (
    <DataCard title="三大法人 台指期未平倉淨部位（口）" fold="closed" foldId="inst" summary={(() => { const f = inst.find((r) => r.investor === "foreign"); return f && f.net_oi != null ? <>外資<br /><b className={`num text-body font-medium ${trendColor(f.net_oi)}`}>{fmtSigned(f.net_oi, 0)}</b> 口</> : undefined; })()} expectedDate={expectedTwDate()} dataDate={instDate} updatedAt={updatedAt} source={TAIFEX} note="淨部位 = 多方未平倉 − 空方未平倉，正數是淨多、負數是淨空；只是部位描述，不是進出場訊號。">
      {!ov ? (
        <Loading />
      ) : (
        <div className="grid gap-4 md:grid-cols-[17rem_1fr]">
          <dl className="space-y-3 text-sm">
            {(['foreign', 'trust', 'dealer'] as const).map((k) => {
              const r = inst.find((x) => x.investor === k);
              return (
                <div key={k}>
                  <dt className="label">{INVESTOR_LABEL[k]}</dt>
                  <dd className={`num mt-0.5 text-xl font-medium ${trendColor(r?.net_oi)}`}>{r?.net_oi != null ? fmtSigned(r.net_oi, 0) : '—'}</dd>
                  <dd className="num text-xs text-ink-mute">多 {fmtInt(r?.long_oi)} / 空 {fmtInt(r?.short_oi)}</dd>
                </div>
              );
            })}
          </dl>
          {series ? <SeriesChart bare title="三大法人 台指期未平倉淨部位（口）" series={series} refLines={REF_ZERO} height={230} /> : <p className="text-sm text-ink-mute">尚無歷史資料</p>}
        </div>
      )}
    </DataCard>
  );
}
