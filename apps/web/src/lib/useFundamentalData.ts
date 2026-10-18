'use client';

import { useEffect, useState } from 'react';
import {
  computeTargetPrice,
  fundamentalSignals,
  impliedEpsTtm,
  riverBands,
  type PricePe,
  type Signal,
  type TargetPrice,
} from '@zys/shared';
import { supabase } from './supabase/client';

export interface RevenueItem {
  yearMonth: string;
  /** 千元 */
  revenue: number;
  yoy: number | null;
  mom: number | null;
}

export interface EpsItem {
  yearQuarter: string;
  /** 單季(缺上一季資料時為 null) */
  eps: number | null;
  /** 財報原始累計值 */
  epsYtd: number | null;
}

export interface FundamentalData {
  series: PricePe[];
  /** 逐日本益比、淨值比、殖利率中的最新一筆 */
  latest: { date: string; close: number | null; pe: number | null; pb: number | null; dividendYield: number | null } | null;
  revenue: RevenueItem[];
  eps: EpsItem[];
  target: TargetPrice;
  /** 河流圖三條帶(僅在目標價可計算時有值) */
  bands: ReturnType<typeof riverBands> | null;
  /** 近四季 EPS(滾動合計)的每日序列 */
  epsTtmSeries: { date: string; value: number | null }[];
  signals: Signal[];
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

/** 載入基本面資料並用 shared 的規則算出目標價與訊號(盤後才會變動,不輪詢)。 */
export function useFundamentalData(code: string) {
  const [data, setData] = useState<FundamentalData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    (async () => {
      const [v, b, r, e] = await Promise.all([
        supabase.from('valuation_daily').select('date, pe, pb, dividend_yield').eq('code', code).order('date', { ascending: false }).limit(400),
        supabase.from('daily_bars').select('date, close').eq('code', code).order('date', { ascending: false }).limit(400),
        supabase.from('monthly_revenue').select('year_month, revenue, yoy, mom').eq('code', code).order('year_month', { ascending: false }).limit(14),
        supabase.from('eps_quarterly').select('year_quarter, eps, eps_ytd').eq('code', code).order('year_quarter', { ascending: false }).limit(4),
      ]);
      if (!alive) return;
      const err = v.error ?? b.error ?? r.error;
      if (err) {
        setError(err.message);
        setLoading(false);
        return;
      }
      const close = new Map((b.data ?? []).map((x) => [x.date as string, Number(x.close)]));
      const rows = (v.data ?? []).reverse();
      const series: PricePe[] = rows.map((x) => ({ date: x.date as string, close: close.get(x.date as string) ?? null, pe: num(x.pe) }));
      const last = rows[rows.length - 1];
      const revenue: RevenueItem[] = (r.data ?? [])
        .map((x) => ({ yearMonth: x.year_month as string, revenue: Number(x.revenue), yoy: num(x.yoy), mom: num(x.mom) }))
        .reverse();
      const target = computeTargetPrice(series);
      setData({
        series,
        latest: last ? { date: last.date as string, close: close.get(last.date as string) ?? null, pe: num(last.pe), pb: num(last.pb), dividendYield: num(last.dividend_yield) } : null,
        revenue,
        // eps 表在尚未執行 eps_ytd 的 SQL 時會讀取失敗;不影響其他區塊
        eps: e.error ? [] : (e.data ?? []).map((x) => ({ yearQuarter: x.year_quarter as string, eps: num(x.eps), epsYtd: num(x.eps_ytd) })),
        target,
        bands: target.status === 'ok' ? riverBands(series, { p20: target.p20!, p50: target.p50!, p80: target.p80! }) : null,
        epsTtmSeries: series.map((s) => ({ date: s.date, value: impliedEpsTtm(s.close, s.pe) })),
        signals: fundamentalSignals(
          revenue.map((x) => ({ yearMonth: x.yearMonth, yoy: x.yoy })),
          series,
        ),
      });
      setError(null);
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [code]);

  return { data, error, loading };
}
