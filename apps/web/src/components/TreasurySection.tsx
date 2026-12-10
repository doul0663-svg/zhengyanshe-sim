'use client';

import { useMemo } from 'react';
import { TREASURY_SPREAD_NOTE, TREASURY_TENORS } from '@zys/shared';
import { expectedUsBondDate } from '@/lib/expectedDate';
import { trendColor } from '@/lib/format';
import { latestOf, useFreshness } from '@/lib/useFreshness';
import { useTreasury } from '@/lib/useOilTreasury';
import { DataCard } from './DataCard';
import { SeriesChart } from './SeriesChart';

const SRC = '美國財政部（每日殖利率曲線 Par Yield Curve）';
const REF_ZERO = [{ value: 0, label: '0（倒掛線）' }];

/** 美國公債殖利率:每個天期一張卡,標明「這個天期代表什麼」;另有 10 年期減 2 年期利差。 */
export function TreasurySection() {
  const { data, error } = useTreasury();
  const fresh = useFreshness();
  const updatedAt = latestOf(fresh.data, 'treasury_daily');

  const spread = useMemo(() => {
    if (!data) return null;
    const y2 = new Map(data['2y'].map((p) => [p.date, p.value]));
    return data['10y'].filter((p) => y2.has(p.date)).map((p) => ({ date: p.date, bp: Math.round((p.value - y2.get(p.date)!) * 100) }));
  }, [data]);

  return (
    <section id="treasury" className="scroll-mt-20 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <h2 className="text-lg font-bold">美國公債殖利率</h2>
        <span className="text-xs text-ink-mute">殖利率 = 持有公債到期的年化報酬；價格漲則殖利率降</span>
      </div>
      {error && <p className="text-sm text-warn">公債資料載入失敗：{error}（資料表可能尚未建立）</p>}
      {!data ? (
        <div className="sk-card" role="status" aria-label="載入中" />
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:[&>*:last-child:nth-child(odd)]:col-span-2">
          {TREASURY_TENORS.map((t) => {
            const pts = data[t.key];
            const last = pts.at(-1);
            const prev = pts.at(-2);
            const bp = last && prev ? Math.round((last.value - prev.value) * 100) : null;
            return (
              <DataCard key={t.key} title={`${t.name}公債殖利率`} fold="closed" foldId={`ty-${t.key}`} summary={last ? <><b className="num text-body font-medium text-ink">{last.value.toFixed(2)}%</b>{bp !== null && bp !== 0 && <span className={`num ${trendColor(bp)}`}> {bp > 0 ? "▲" : "▼"}{Math.abs(bp)} bp</span>}</> : undefined} dataDate={last?.date ?? null} updatedAt={updatedAt} expectedDate={expectedUsBondDate()} source={SRC}>
                <p className="mb-2 rounded-md bg-paper px-3 py-2 text-xs leading-relaxed text-ink-soft">
                  <b className="text-ink">代表性：</b>
                  {t.role}
                </p>
                <div className="mb-2 flex items-baseline gap-3">
                  <span className="num text-2xl font-medium">{last ? `${last.value.toFixed(2)}%` : '—'}</span>
                  <span className={`num text-sm ${trendColor(bp)}`}>{bp !== null ? `${bp >= 0 ? '+' : '−'}${Math.abs(bp)} bp（較前一日）` : ''}</span>
                </div>
                {pts.length ? (
                  <SeriesChart bare title={`${t.name}殖利率`} series={[{ id: t.key, kind: 'line', label: `${t.name}殖利率（%）`, color: '#2f7fc1', data: pts.map((p) => ({ time: p.date, value: p.value })) }]} height={170} />
                ) : (
                  <p className="text-sm text-ink-mute">尚無資料</p>
                )}
              </DataCard>
            );
          })}
          <DataCard title="10 年期減 2 年期利差" fold="closed" foldId="ty-spread" summary={spread?.at(-1) ? <b className={`num text-body font-medium ${trendColor(spread.at(-1)!.bp)}`}>{spread.at(-1)!.bp >= 0 ? "+" : "−"}{Math.abs(spread.at(-1)!.bp)} bp</b> : undefined} dataDate={spread?.at(-1)?.date ?? null} updatedAt={updatedAt} expectedDate={expectedUsBondDate()} source={SRC} note={TREASURY_SPREAD_NOTE}>
            <p className="mb-2 rounded-md bg-paper px-3 py-2 text-xs leading-relaxed text-ink-soft">
              <b className="text-ink">代表性：</b>殖利率曲線的形狀。長天期減短天期，正值代表曲線向上（正常），負值代表倒掛。
            </p>
            <div className="mb-2 flex items-baseline gap-3">
              <span className={`num text-2xl font-medium ${trendColor(spread?.at(-1)?.bp)}`}>{spread?.at(-1) ? `${spread.at(-1)!.bp >= 0 ? '+' : '−'}${Math.abs(spread.at(-1)!.bp)} bp` : '—'}</span>
            </div>
            {spread?.length ? (
              <SeriesChart bare title="10Y−2Y 利差（bp）" series={[{ id: 'spread', kind: 'line', label: '利差（bp）', color: '#8e44ad', data: spread.map((p) => ({ time: p.date, value: p.bp })) }]} refLines={REF_ZERO} height={170} />
            ) : (
              <p className="text-sm text-ink-mute">尚無資料</p>
            )}
          </DataCard>
        </div>
      )}
    </section>
  );
}
