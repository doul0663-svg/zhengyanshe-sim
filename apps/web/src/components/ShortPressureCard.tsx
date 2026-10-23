'use client';

import { useMemo } from 'react';
import { fmtInt, fmtSigned, fmtYmd, trendColor } from '@/lib/format';
import { useShortPressure } from '@/lib/useShortPressure';
import { SeriesChart, type SeriesSpec } from './SeriesChart';

const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

/**
 * 當日沖銷與借券賣出(證交所,僅上市股)。
 * 當沖比率 = 當日沖銷成交股數 ÷ 當日總成交股數,看短線交易的熱度;借券賣出餘額看放空的累積量。
 * 只描述現況,不是買賣建議。
 */
export function ShortPressureCard({ code, volume }: { code: string; volume: Map<string, number> }) {
  const { data, error } = useShortPressure(code);

  const view = useMemo(() => {
    if (!data) return null;
    // 當沖比率:成交股數(股)÷1000 = 張;除以當日成交量(張)
    const ratio = data.dt
      .map((r) => {
        const v = volume.get(r.date);
        return v && v > 0 ? { date: r.date, pct: Math.min(100, (r.shares / 1000 / v) * 100), lots: Math.round(r.shares / 1000) } : null;
      })
      .filter((x): x is { date: string; pct: number; lots: number } => x !== null);
    return { ratio, sbl: data.sbl };
  }, [data, volume]);

  if (error) return <section className="card p-5 text-sm text-amber-700">當沖與借券資料載入失敗:{error}</section>;
  if (!view) return <div className="card h-40 animate-pulse bg-paper" />;
  if (view.ratio.length === 0 && view.sbl.length === 0) {
    return (
      <section className="card space-y-2 p-5 sm:p-6">
        <h2 className="text-xl font-bold">當沖與借券賣出</h2>
        <p className="text-[15px] leading-7 text-ink-soft">這檔目前沒有資料。可能是上櫃股票(這兩項目前只提供上市股),或這檔近期沒有當沖與借券賣出。</p>
      </section>
    );
  }

  const lastR = view.ratio.at(-1);
  const r5 = avg(view.ratio.slice(-5).map((r) => r.pct));
  const r20 = avg(view.ratio.slice(-20).map((r) => r.pct));
  const lastS = view.sbl.at(-1);
  const prevS = view.sbl.at(-2);
  const lots = (shares: number) => Math.round(shares / 1000);

  const ratioSeries: SeriesSpec[] = view.ratio.length >= 2 ? [{ id: 'dt', kind: 'line', label: '當沖比率 %', color: '#c2410c', data: view.ratio.map((r) => ({ time: r.date, value: Math.round(r.pct * 100) / 100 })) }] : [];
  const sblSeries: SeriesSpec[] = view.sbl.length >= 2 ? [{ id: 'sbl', kind: 'line', label: '借券賣出餘額(張)', color: '#2f7fc1', data: view.sbl.map((r) => ({ time: r.date, value: lots(r.balance) })) }] : [];

  return (
    <section className="card space-y-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-bold">當沖與借券賣出</h2>
        <p className="text-[13px] text-ink-faint">資料日 {fmtYmd((lastR?.date ?? lastS?.date)!)} · 僅上市股</p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-md bg-paper px-4 py-3">
          <p className="label">當沖比率(最新)</p>
          <p className="num mt-1 text-xl font-medium">{lastR ? `${lastR.pct.toFixed(1)}%` : '—'}</p>
          <p className="text-[13px] text-ink-faint">{lastR ? `當沖 ${fmtInt(lastR.lots)} 張` : ''}</p>
        </div>
        <div className="rounded-md bg-paper px-4 py-3">
          <p className="label">當沖比率 5 日 / 20 日平均</p>
          <p className="num mt-1 text-xl font-medium">{r5 === null ? '—' : `${r5.toFixed(1)}%`}<span className="text-ink-faint"> / </span>{r20 === null ? '—' : `${r20.toFixed(1)}%`}</p>
          <p className="text-[13px] text-ink-faint">最新比率高於平均代表短線較熱</p>
        </div>
        <div className="rounded-md bg-paper px-4 py-3">
          <p className="label">借券賣出餘額</p>
          <p className="num mt-1 text-xl font-medium">{lastS ? `${fmtInt(lots(lastS.balance))} 張` : '—'}</p>
          <p className={`num text-[13px] ${trendColor(lastS && prevS ? lastS.balance - prevS.balance : null)}`}>{lastS && prevS ? `較前日 ${fmtSigned(lots(lastS.balance - prevS.balance), 0)} 張` : ''}</p>
        </div>
        <div className="rounded-md bg-paper px-4 py-3">
          <p className="label">借券當日賣出</p>
          <p className="num mt-1 text-xl font-medium">{lastS ? `${fmtInt(lots(lastS.sell))} 張` : '—'}</p>
          <p className="text-[13px] text-ink-faint">當天新增借券賣出的量</p>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {ratioSeries.length > 0 && <SeriesChart bare title="當沖比率(近 60 日)" series={ratioSeries} height={240} tight />}
        {sblSeries.length > 0 && <SeriesChart bare title="借券賣出餘額(近 60 日)" series={sblSeries} height={240} tight />}
      </div>
      <p className="text-[13px] leading-5 text-ink-faint">來源:證交所當日沖銷交易統計與借券賣出彙總,盤後公布。當沖比率 = 當沖成交股數 ÷ 當日總成交股數。借券賣出是放空的一種,餘額高代表放空部位累積,但也可能是法人避險,不等於看壞。這些只描述現況,不是買賣建議。</p>
    </section>
  );
}
