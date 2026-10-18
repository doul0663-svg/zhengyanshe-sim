'use client';

import { useCallback } from 'react';
import { usePolling } from './hooks';
import { supabase } from './supabase/client';

export interface FuturesRow {
  trade_date: string;
  session: 'day' | 'night';
  close: number | null;
  high: number | null;
  low: number | null;
  volume: number | null;
}
export interface PcrRow {
  trade_date: string;
  pcr_volume: number | null;
  pcr_oi: number | null;
}
export interface InstRow {
  trade_date: string;
  investor: 'foreign' | 'trust' | 'dealer';
  long_oi: number | null;
  short_oi: number | null;
  net_oi: number | null;
}
export interface MacroEvent {
  id: string;
  event_key: string;
  title: string;
  release_at: string;
  importance: number;
  unit: string | null;
  previous: number | null;
  forecast: number | null;
  forecast_source: string | null;
  actual: number | null;
  source: string | null;
}

export interface MarketOverviewData {
  futures: FuturesRow[];
  pcr: PcrRow[];
  inst: InstRow[];
  events: MacroEvent[];
}

const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));

/** 載入市場總覽資料(期貨盤後才變動、總經事件可能在公布後更新,每 60 秒更新一次即可)。 */
export function useMarketOverview() {
  const fetcher = useCallback(async (): Promise<MarketOverviewData> => {
    const now = Date.now();
    const from = new Date(now - 35 * 86_400_000).toISOString();
    const to = new Date(now + 45 * 86_400_000).toISOString();
    const [f, p, i, e] = await Promise.all([
      supabase.from('futures_daily').select('trade_date, session, close, high, low, volume').eq('contract', 'TX').order('trade_date', { ascending: false }).limit(12),
      supabase.from('options_pcr').select('trade_date, pcr_volume, pcr_oi').order('trade_date', { ascending: false }).limit(20),
      supabase.from('futures_institutional').select('trade_date, investor, long_oi, short_oi, net_oi').eq('contract', 'TX').order('trade_date', { ascending: false }).limit(9),
      supabase.from('macro_events').select('id, event_key, title, release_at, importance, unit, previous, forecast, forecast_source, actual, source').gte('release_at', from).lte('release_at', to).order('release_at'),
    ]);
    const err = f.error ?? p.error ?? i.error ?? e.error;
    if (err) throw new Error(err.message);
    return {
      futures: (f.data ?? []).map((r) => ({ ...r, close: n(r.close), high: n(r.high), low: n(r.low), volume: n(r.volume) })) as FuturesRow[],
      pcr: (p.data ?? []).map((r) => ({ trade_date: r.trade_date as string, pcr_volume: n(r.pcr_volume), pcr_oi: n(r.pcr_oi) })),
      inst: (i.data ?? []).map((r) => ({ ...r, long_oi: n(r.long_oi), short_oi: n(r.short_oi), net_oi: n(r.net_oi) })) as InstRow[],
      events: (e.data ?? []).map((r) => ({ ...r, previous: n(r.previous), forecast: n(r.forecast), actual: n(r.actual) })) as MacroEvent[],
    };
  }, []);
  return usePolling(fetcher, 60_000);
}
