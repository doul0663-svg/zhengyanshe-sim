'use client';

import { useEffect, useRef, useState } from 'react';
import { indicatorStatuses, isWeekend, taipeiParts, type Bar, type IndicatorRow, type IndicatorStatus, type Signal } from '@zys/shared';
import { supabase } from './supabase/client';

export interface IndRow {
  date: string;
  ma5: number | null; ma10: number | null; ma20: number | null; ma60: number | null;
  dif: number | null; dea: number | null; macd_hist: number | null;
  k: number | null; d: number | null;
  bb_upper: number | null; bb_mid: number | null; bb_lower: number | null;
  rsi14: number | null;
  vol_ma5: number | null;
}

export interface ChartData {
  bars: Bar[];
  ind: IndRow[];
  signals: Signal[];
  signalDate: string | null;
  /** 各指標目前狀態(偏多/偏空/中性),以最新一根 K 線判讀 */
  statuses: IndicatorStatus[];
}

const N = 260; // 約一年交易日
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

/** 一次載入個股的日 K、指標與最新訊號(盤後才會變動,所以不輪詢)。 */
export function useChartData(code: string) {
  const [data, setData] = useState<ChartData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  // 收盤後(平日 14:20 起)今天的日 K 還沒進來時,每 2 分鐘自動重讀一次,公布後畫面會自己更新,不用重新整理
  const [tick, setTick] = useState(0);
  const lastDate = useRef<string | null>(null);
  const loadedCode = useRef<string | null>(null);
  useEffect(() => {
    const id = setInterval(() => {
      const p = taipeiParts();
      if (isWeekend(p) || p.minutesOfDay < 14 * 60 + 20 || (lastDate.current ?? '') >= p.date) return;
      setTick((t) => t + 1);
    }, 120_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    let alive = true;
    if (loadedCode.current !== code) {
      loadedCode.current = code;
      setLoading(true);
    }
    (async () => {
      const [b, i, s] = await Promise.all([
        supabase.from('daily_bars').select('date, open, high, low, close, volume').eq('code', code).order('date', { ascending: false }).limit(N),
        supabase.from('indicators_daily').select('*').eq('code', code).order('date', { ascending: false }).limit(N),
        supabase.from('signals_daily').select('date, signals').eq('code', code).order('date', { ascending: false }).limit(1),
      ]);
      if (!alive) return;
      const err = b.error ?? i.error ?? s.error;
      if (err) {
        setError(err.message);
        setLoading(false);
        return;
      }
      const bars: Bar[] = (b.data ?? [])
        .map((r) => ({ date: r.date as string, open: Number(r.open), high: Number(r.high), low: Number(r.low), close: Number(r.close), volume: Number(r.volume) }))
        .reverse();
      const ind: IndRow[] = (i.data ?? [])
        .map((r) => ({
          date: r.date as string,
          ma5: num(r.ma5), ma10: num(r.ma10), ma20: num(r.ma20), ma60: num(r.ma60),
          dif: num(r.dif), dea: num(r.dea), macd_hist: num(r.macd_hist),
          k: num(r.k), d: num(r.d),
          bb_upper: num(r.bb_upper), bb_mid: num(r.bb_mid), bb_lower: num(r.bb_lower),
          rsi14: num(r.rsi14),
          vol_ma5: num(r.vol_ma5),
        }))
        .reverse();
      // 指標列依日期對齊到日 K,轉成 shared 的格式後判讀各指標狀態
      const indBy = new Map(ind.map((r) => [r.date, r]));
      const aligned: IndicatorRow[] = bars.map((b) => {
        const r = indBy.get(b.date);
        return {
          ma5: r?.ma5 ?? null, ma10: r?.ma10 ?? null, ma20: r?.ma20 ?? null, ma60: r?.ma60 ?? null,
          dif: r?.dif ?? null, dea: r?.dea ?? null, macdHist: r?.macd_hist ?? null,
          k: r?.k ?? null, d: r?.d ?? null,
          bbUpper: r?.bb_upper ?? null, bbMid: r?.bb_mid ?? null, bbLower: r?.bb_lower ?? null,
          rsi14: r?.rsi14 ?? null, volMa5: r?.vol_ma5 ?? null, volMa20: null,
        };
      });
      setData({
        bars,
        ind,
        signals: (s.data?.[0]?.signals as Signal[]) ?? [],
        signalDate: (s.data?.[0]?.date as string) ?? null,
        statuses: indicatorStatuses(bars, aligned),
      });
      lastDate.current = bars[bars.length - 1]?.date ?? null;
      setError(null);
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [code, tick]);

  return { data, error, loading };
}
