'use client';

import { useMemo } from 'react';
import { US_INDEX_NOTE, US_INDICES, latestChange, rebase100 } from '@zys/shared';
import { trendColor } from '@/lib/format';
import { useUsIndices } from '@/lib/useUsIndices';
import { SeriesChart, type SeriesSpec } from './SeriesChart';

const LINE_COLORS: Record<string, string> = { spx: '#2f7fc1', sox: '#d63a3a', ixic: '#e08a1e', rut: '#8e44ad' };
const num = (v: number, d = 2) => v.toLocaleString('zh-TW', { minimumFractionDigits: d, maximumFractionDigits: d });
const signed = (v: number, d = 2) => `${v >= 0 ? '+' : '−'}${num(Math.abs(v), d)}`;

/** 美股四大指數:最新收盤與漲跌、四張日 K 圖,以及起點 = 100 的相對表現比較圖。 */
export function UsIndices() {
  const { data, error } = useUsIndices();

  const view = useMemo(() => {
    if (!data) return null;
    const cards = US_INDICES.map((i) => ({ ...i, bars: data[i.key], change: latestChange(data[i.key]) }));
    // 相對表現:取四個指數都有資料的日期,以第一個共同日為 100
    const common = data.spx.map((b) => b.date).filter((d) => US_INDICES.every((i) => data[i.key].some((b) => b.date === d)));
    const rel: SeriesSpec[] = US_INDICES.map((i) => {
      const by = new Map(data[i.key].map((b) => [b.date, b.close]));
      const v = rebase100(common.map((d) => by.get(d) ?? null));
      return { id: i.key, kind: 'line', label: i.name, color: LINE_COLORS[i.key]!, data: common.map((d, k) => ({ time: d, value: v[k] ?? null })) };
    });
    const latestDate = data.spx.at(-1)?.date ?? null;
    return { cards, rel, latestDate, empty: US_INDICES.every((i) => data[i.key].length === 0) };
  }, [data]);

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <h2 className="text-lg font-bold">美股指數{view?.latestDate ? <span className="ml-2 text-sm font-normal text-ink-faint">最新交易日 {view.latestDate}(美國日期)</span> : null}</h2>
        <span className="text-xs text-ink-faint">每日收盤資料,紅漲綠跌(沿用台股慣例)</span>
      </div>
      {error && <p className="text-sm text-amber-700">美股指數載入失敗:{error}</p>}
      {!view ? (
        <p className="text-sm text-ink-faint">載入中…</p>
      ) : view.empty ? (
        <p className="text-sm text-ink-faint">尚無美股指數資料(每個美股交易日收盤後,台北時間早上 7 點起更新)。</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {view.cards.map((c) => (
              <div key={c.key} className="card p-4">
                <p className="label">{c.name}</p>
                <p className={`num mt-0.5 text-xl font-medium ${trendColor(c.change?.change)}`}>{c.change ? num(c.change.close) : '—'}</p>
                <p className={`num text-sm ${trendColor(c.change?.change)}`}>{c.change ? `${signed(c.change.change)}(${signed(c.change.pct)}%)` : ''}</p>
              </div>
            ))}
          </div>
          <SeriesChart title="四大美股指數相對表現(起點 = 100)" series={view.rel} height={240} note="把四個指數的起點都換算成 100,方便比較同一段期間誰漲得多、誰跌得多;只呈現歷史走勢。" />
          <div className="grid gap-3 lg:grid-cols-2">
            {view.cards.map((c) => (
              <SeriesChart key={c.key} title={`${c.name} 日 K`} series={[{ id: c.key, kind: 'candle', label: '日 K(紅漲綠跌)', data: c.bars.map((b) => ({ time: b.date, open: b.open, high: b.high, low: b.low, close: b.close })) }]} height={220} />
            ))}
          </div>
          <p className="text-xs text-ink-faint">{US_INDEX_NOTE}</p>
        </>
      )}
    </section>
  );
}
