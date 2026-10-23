'use client';

import { useEffect, useMemo, useState } from 'react';
import { fmtInt, fmtSigned, fmtYmd, trendColor } from '@/lib/format';
import { supabase } from '@/lib/supabase/client';
import { SeriesChart, type SeriesSpec } from './SeriesChart';

interface Row {
  date: string;
  marginLots: number;
  shortLots: number;
  marginAmountK: number;
}

/** 百分位:最新值在歷史資料中排第幾(0 = 最低、100 = 最高)。只描述相對位置,不是買賣訊號。 */
const position = (values: number[], v: number) => (values.length < 20 ? null : Math.round((values.filter((x) => x <= v).length / values.length) * 100));

/** 全市場(上市)融資融券餘額:融資金額、融資餘額、融券餘額與券資比,附近一年的相對位置。 */
export function MarketMarginCard() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data, error: err } = await supabase.from('market_margin').select('date, margin_lots, short_lots, margin_amount_k').order('date', { ascending: false }).limit(260);
      if (!alive) return;
      if (err) {
        setError(err.message);
        setRows([]);
        return;
      }
      setRows((data ?? []).map((r) => ({ date: r.date as string, marginLots: Number(r.margin_lots), shortLots: Number(r.short_lots), marginAmountK: Number(r.margin_amount_k) })).reverse());
    })();
    return () => {
      alive = false;
    };
  }, []);

  const view = useMemo(() => {
    if (!rows || rows.length === 0) return null;
    const last = rows[rows.length - 1]!;
    const prev = rows.length > 1 ? rows[rows.length - 2]! : null;
    const ratio = (r: Row) => (r.marginLots > 0 ? (r.shortLots / r.marginLots) * 100 : 0);
    const amountPos = position(rows.map((r) => r.marginAmountK), last.marginAmountK);
    const series: SeriesSpec[] = [{ id: 'amt', kind: 'line', label: '融資金額(億元)', color: '#c2410c', data: rows.map((r) => ({ time: r.date, value: Math.round(r.marginAmountK / 1e5) })) }];
    const ratioSeries: SeriesSpec[] = [{ id: 'ratio', kind: 'line', label: '券資比 %', color: '#2f7fc1', data: rows.map((r) => ({ time: r.date, value: Math.round(ratio(r) * 100) / 100 })) }];
    return { last, prev, ratio: ratio(last), amountPos, series, ratioSeries, n: rows.length };
  }, [rows]);

  if (error) return <section className="card p-5 text-sm text-amber-700">整體市場融資融券載入失敗:{error}</section>;
  if (rows === null) return <div className="card h-40 animate-pulse bg-paper" />;
  if (!view) return <section className="card p-5 text-[15px] leading-7 text-ink-soft">整體市場融資融券資料尚未建立。</section>;

  const { last, prev } = view;
  const tag = view.amountPos === null ? null : view.amountPos >= 80 ? ['偏高', 'bg-red-100 text-up'] : view.amountPos <= 20 ? ['偏低', 'bg-green-100 text-down'] : ['中間', 'bg-paper text-ink-soft'];
  const dLots = prev ? last.marginLots - prev.marginLots : null;
  const dShort = prev ? last.shortLots - prev.shortLots : null;
  const dAmt = prev ? (last.marginAmountK - prev.marginAmountK) / 1e5 : null;

  return (
    <section className="card space-y-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-bold">整體市場融資融券(上市)</h2>
        <p className="text-[13px] text-ink-faint">資料日 {fmtYmd(last.date)}</p>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-md bg-paper px-4 py-3">
          <p className="label">融資金額餘額</p>
          <p className="num mt-1 text-xl font-medium">{fmtInt(Math.round(last.marginAmountK / 1e5))} 億</p>
          <p className={`num text-[13px] ${trendColor(dAmt)}`}>{dAmt === null ? '' : `較前日 ${fmtSigned(Math.round(dAmt), 0)} 億`}</p>
          {tag && <p className="mt-1"><span className={`rounded px-1.5 py-0.5 text-xs ${tag[1]}`}>{tag[0]}</span> <span className="text-[13px] text-ink-faint">近 {view.n} 日第 {view.amountPos} 百分位</span></p>}
        </div>
        <div className="rounded-md bg-paper px-4 py-3">
          <p className="label">融資餘額(張)</p>
          <p className="num mt-1 text-xl font-medium">{fmtInt(last.marginLots)}</p>
          <p className={`num text-[13px] ${trendColor(dLots)}`}>{dLots === null ? '' : `較前日 ${fmtSigned(dLots, 0)} 張`}</p>
        </div>
        <div className="rounded-md bg-paper px-4 py-3">
          <p className="label">融券餘額(張)</p>
          <p className="num mt-1 text-xl font-medium">{fmtInt(last.shortLots)}</p>
          <p className={`num text-[13px] ${trendColor(dShort)}`}>{dShort === null ? '' : `較前日 ${fmtSigned(dShort, 0)} 張`}</p>
        </div>
        <div className="rounded-md bg-paper px-4 py-3">
          <p className="label">券資比</p>
          <p className="num mt-1 text-xl font-medium">{view.ratio.toFixed(2)}%</p>
          <p className="text-[13px] text-ink-faint">融券餘額 ÷ 融資餘額</p>
        </div>
      </div>
      <p className="text-[15px] leading-7 text-ink-soft">融資是借錢買股票,融資金額高代表散戶槓桿多、市場偏熱;融券是借股票賣出,券資比越高代表放空相對融資越多。這只描述市場的槓桿與放空現況,位置百分位只是相對近一年的高低,不是買賣訊號。</p>
      <div className="grid gap-4 lg:grid-cols-2">
        {rows.length >= 2 && <SeriesChart bare title="融資金額餘額(億元)" series={view.series} height={240} tight />}
        {rows.length >= 2 && <SeriesChart bare title="券資比(%)" series={view.ratioSeries} height={240} tight />}
      </div>
      <p className="text-[13px] leading-5 text-ink-faint">來源:證交所信用交易統計(上市市場,盤後約 21:30 公布);上櫃市場另有統計,本站目前未納入。</p>
    </section>
  );
}
