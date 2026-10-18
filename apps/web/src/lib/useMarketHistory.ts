'use client';

import { useCallback } from 'react';
import { usePolling } from './hooks';
import { supabase } from './supabase/client';

export interface MarketHistory {
  futures: { trade_date: string; session: 'day' | 'night'; open: number | null; high: number | null; low: number | null; close: number | null }[];
  pcr: { trade_date: string; pcr_volume: number | null; pcr_oi: number | null }[];
  inst: { trade_date: string; investor: 'foreign' | 'trust' | 'dealer'; net_oi: number | null }[];
}

const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));

/** 載入台指期、Put/Call Ratio、三大法人期貨的歷史資料(由舊到新)。盤後才變動,5 分鐘更新一次即可。 */
export function useMarketHistory() {
  const fetcher = useCallback(async (): Promise<MarketHistory> => {
    const [f, p, i] = await Promise.all([
      supabase.from('futures_daily').select('trade_date, session, open, high, low, close').eq('contract', 'TX').order('trade_date', { ascending: false }).limit(500),
      supabase.from('options_pcr').select('trade_date, pcr_volume, pcr_oi').order('trade_date', { ascending: false }).limit(260),
      supabase.from('futures_institutional').select('trade_date, investor, net_oi').eq('contract', 'TX').order('trade_date', { ascending: false }).limit(780),
    ]);
    const err = f.error ?? p.error ?? i.error;
    if (err) throw new Error(err.message);
    return {
      futures: (f.data ?? []).map((r) => ({ trade_date: r.trade_date as string, session: r.session as 'day' | 'night', open: n(r.open), high: n(r.high), low: n(r.low), close: n(r.close) })).reverse(),
      pcr: (p.data ?? []).map((r) => ({ trade_date: r.trade_date as string, pcr_volume: n(r.pcr_volume), pcr_oi: n(r.pcr_oi) })).reverse(),
      inst: (i.data ?? []).map((r) => ({ trade_date: r.trade_date as string, investor: r.investor as 'foreign' | 'trust' | 'dealer', net_oi: n(r.net_oi) })).reverse(),
    };
  }, []);
  return usePolling(fetcher, 300_000);
}
