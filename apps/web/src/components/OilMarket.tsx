'use client';

import { useMemo } from 'react';
import { OIL_SERIES, type OilKey } from '@zys/shared';
import { expectedUsDate } from '@/lib/expectedDate';
import { fmtYmd, trendColor } from '@/lib/format';
import { latestOf, useFreshness } from '@/lib/useFreshness';
import { useOil, type OilBar } from '@/lib/useOilTreasury';
import { DataCard } from './DataCard';
import { SeriesChart, type SeriesSpec } from './SeriesChart';

const num = (v: number, d = 2) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const signed = (v: number, d = 2) => `${v >= 0 ? '+' : '−'}${num(Math.abs(v), d)}`;
const COLORS: Record<OilKey, string> = { wti_fut: '#2f7fc1', wti_spot: '#8e44ad', brent_fut: '#e08a1e', brent_spot: '#c0392b' };

function change(bars: OilBar[]) {
  if (bars.length < 2) return null;
  const last = bars[bars.length - 1]!.close;
  const prev = bars[bars.length - 2]!.close;
  return { close: last, change: last - prev, pct: (last / prev - 1) * 100 };
}

/** 原油分頁:WTI 與布蘭特的期貨與現貨,每份數據一張卡、一張圖,再加期現貨對照。 */
export function OilMarket() {
  const { data, error } = useOil();
  const fresh = useFreshness();
  const updatedAt = latestOf(fresh.data, 'commodities_daily');

  const compare = useMemo(() => {
    if (!data) return null;
    const mk = (fut: OilKey, spot: OilKey, name: string) => {
      const f = new Map(data[fut].map((b) => [b.date, b.close]));
      const s = new Map(data[spot].map((b) => [b.date, b.close]));
      const dates = [...new Set([...f.keys(), ...s.keys()])].sort().slice(-120);
      const common = [...f.keys()].filter((d) => s.has(d)).sort().at(-1) ?? null;
      const series: SeriesSpec[] = [
        { id: `${fut}-c`, kind: 'line', label: `${name}期貨`, color: COLORS[fut], data: dates.map((d) => ({ time: d, value: f.get(d) ?? null })) },
        { id: `${spot}-c`, kind: 'line', label: `${name}現貨`, color: COLORS[spot], data: dates.map((d) => ({ time: d, value: s.get(d) ?? null })) },
      ];
      return { series, common, basis: common ? f.get(common)! - s.get(common)! : null, fut: common ? f.get(common)! : null, spot: common ? s.get(common)! : null };
    };
    return { wti: mk('wti_fut', 'wti_spot', 'WTI '), brent: mk('brent_fut', 'brent_spot', '布蘭特') };
  }, [data]);

  if (error) return <p className="text-body-sm text-warn">原油資料暫時讀不到，請稍後按「更新資料」再試。</p>;
  if (!data) return <div className="sk-card" role="status" aria-label="載入中" />;

  return (
    <div className="space-y-4">
      {/* 期貨（有圖的展開卡）一排、現貨（收合的摘要卡）另一排：兩種卡不並排，才不會出現一大塊空白卡 */}
      {[OIL_SERIES.filter((s) => s.kind === 'futures'), OIL_SERIES.filter((s) => s.kind !== 'futures')].map((group, gi) => (
      <div key={gi} className={`grid grid-cols-1 gap-3 lg:grid-cols-2 lg:[&>*:last-child:nth-child(odd)]:col-span-2 ${gi === 1 ? 'lg:items-start' : ''}`}>
        {group.map((s) => {
          const bars = data[s.key];
          const c = change(bars);
          const isFut = s.kind === 'futures';
          const spec: SeriesSpec | null =
            bars.length === 0
              ? null
              : isFut
                ? { id: s.key, kind: 'candle', label: '日 K（紅漲綠跌）', data: bars.filter((b) => b.open !== null && b.high !== null && b.low !== null).map((b) => ({ time: b.date, open: b.open!, high: b.high!, low: b.low!, close: b.close })) }
                : { id: s.key, kind: 'line', label: s.name, color: COLORS[s.key], data: bars.map((b) => ({ time: b.date, value: b.close })) };
          return (
            <DataCard key={s.key} title={s.name} fold={isFut ? undefined : "closed"} foldId={isFut ? undefined : `oil-${s.key}`} summary={c ? <><b className={`num text-body font-medium ${trendColor(c.change)}`}>{num(c.close)}</b><br />{signed(c.change)}（{signed(c.pct)}%）</> : undefined} dataDate={bars.at(-1)?.date ?? null} updatedAt={updatedAt} expectedDate={isFut ? expectedUsDate() : undefined} source={s.source} note={s.note}>
              <div className="mb-2 flex items-baseline gap-3">
                <span className={`num text-num-lg ${trendColor(c?.change)}`}>{c ? num(c.close) : '—'}</span>
                <span className="text-caption text-ink-mute">{s.unit}</span>
                <span className={`num text-body-sm ${trendColor(c?.change)}`}>{c ? `${signed(c.change)}（${signed(c.pct)}%）` : ''}</span>
              </div>
              {spec ? <SeriesChart bare title={s.name} series={[spec]} height={200} /> : <p className="text-body-sm text-ink-mute">尚無資料（每天自動更新）</p>}
            </DataCard>
          );
        })}
      </div>
      ))}

      {compare && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:items-start">
          {([["wti", "WTI 期貨與現貨對照", compare.wti], ["brent", "布蘭特期貨與現貨對照", compare.brent]] as const).map(([cid, title, c]) => (
            <DataCard key={title} title={title} fold="closed" foldId={`oil-cmp-${cid}`} summary={c.common ? <>基差<br /><b className={`num text-body font-medium ${trendColor(c.basis)}`}>{signed(c.basis!)}</b></> : undefined} dataDate={c.common} updatedAt={updatedAt} note="期貨是約定未來交割的價格，現貨是當下交易的價格，兩者的差距稱為基差。現貨資料有 1 到數日的延遲，所以基差用「兩邊都有資料的最新一天」計算；期貨連續合約換月時也會讓基差暫時變大。">
              <p className="mb-2 text-body-sm text-ink-soft">
                {c.common ? (
                  <>
                    {fmtYmd(c.common)} 期貨 <span className="num text-ink">{num(c.fut!)}</span>、現貨 <span className="num text-ink">{num(c.spot!)}</span>，基差（期貨 − 現貨）{' '}
                    <span className={`num ${trendColor(c.basis)}`}>{signed(c.basis!)}</span> 美元/桶
                  </>
                ) : (
                  '目前沒有兩邊都有資料的日期'
                )}
              </p>
              <SeriesChart bare title={title} series={c.series} height={210} />
            </DataCard>
          ))}
        </div>
      )}
    </div>
  );
}
