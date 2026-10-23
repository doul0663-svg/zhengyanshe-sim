'use client';

import { useEffect, useState } from 'react';
import { computeIndicators, indicatorStatuses, type Bar } from '@zys/shared';
import type { ChartData, IndRow } from './useChartData';
import { supabase } from './supabase/client';

/** 現貨 = 加權指數;期貨 = 台指期(TX)日盤或夜盤 */
export type IndexKind = 'spot' | 'futures';

export const INDEX_KIND_LABEL: Record<IndexKind, string> = { spot: '加權指數', futures: '台指期(日夜盤合併)' };

const N = 300;

/** 把一串日 K 轉成圖表要用的資料:指標由 shared 的規則在瀏覽器算(與個股同一套)。 */
export function buildChartData(bars: Bar[]): ChartData {
  const ind = computeIndicators(bars);
  const rows: IndRow[] = ind.map((r, i) => ({
    date: bars[i]!.date,
    ma5: r.ma5, ma10: r.ma10, ma20: r.ma20, ma60: r.ma60,
    dif: r.dif, dea: r.dea, macd_hist: r.macdHist,
    k: r.k, d: r.d,
    bb_upper: r.bbUpper, bb_mid: r.bbMid, bb_lower: r.bbLower,
    rsi14: r.rsi14, vol_ma5: r.volMa5,
  }));
  return { bars, ind: rows, signals: [], signalDate: null, statuses: indicatorStatuses(bars, ind) };
}

/** 載入加權指數或台指期的日 K(由舊到新)與指標。盤後才變動,載入一次即可。 */
export function useIndexChart(kind: IndexKind) {
  const [data, setData] = useState<ChartData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    const fail = (message: string) => {
      setError(message);
      setLoading(false);
    };
    (async () => {
      let bars: Bar[] = [];
      if (kind === 'spot') {
        const { data: rows, error: err } = await supabase.from('index_daily').select('date, open, high, low, close').order('date', { ascending: false }).limit(N);
        if (!alive) return;
        if (err) return fail(err.message);
        bars = (rows ?? []).map((r) => ({ date: r.date as string, open: Number(r.open), high: Number(r.high), low: Number(r.low), close: Number(r.close), volume: 0 }));
      } else {
        // 台指期把日盤與夜盤合成「一個交易日」的一根 K 棒:夜盤(前一天 15:00 起到當天 05:00)接著當天的日盤。
        // 資料裡夜盤的日期是它開始的那一天,所以第 D 天的合併 K = 前一個夜盤 + 第 D 天日盤:
        // 開 = 夜盤開、高 = 兩者最高、低 = 兩者最低、收 = 日盤收盤、量 = 兩者相加。
        const { data: rows, error: err } = await supabase
          .from('futures_daily')
          .select('trade_date, session, open, high, low, close, volume')
          .eq('contract', 'TX')
          .order('trade_date', { ascending: false })
          .limit(N * 2 + 4);
        if (!alive) return;
        if (err) return fail(err.message);
        const day = new Map<string, Bar>();
        const night: Bar[] = [];
        for (const r of rows ?? []) {
          if (r.open === null || r.high === null || r.low === null || r.close === null) continue;
          const bar = { date: r.trade_date as string, open: Number(r.open), high: Number(r.high), low: Number(r.low), close: Number(r.close), volume: Number(r.volume ?? 0) };
          if (r.session === 'day') day.set(bar.date, bar);
          else night.push(bar);
        }
        night.sort((x, y) => x.date.localeCompare(y.date));
        const days = [...day.keys()].sort();
        for (const d of days) {
          const dayBar = day.get(d)!;
          const prevNight = [...night].reverse().find((nb) => nb.date < d);
          bars.push(
            prevNight
              ? { date: d, open: prevNight.open, high: Math.max(prevNight.high, dayBar.high), low: Math.min(prevNight.low, dayBar.low), close: dayBar.close, volume: prevNight.volume + dayBar.volume }
              : dayBar,
          );
        }
        bars.reverse();
        bars = bars.slice(0, N);
      }
      bars.reverse();
      setData(bars.length > 0 ? buildChartData(bars) : null);
      setError(null);
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [kind]);

  return { data, error, loading };
}
