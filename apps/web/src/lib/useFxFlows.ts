'use client';

import { useCallback } from 'react';
import type { FlowInvestor } from '@zys/shared';
import { usePolling } from './hooks';
import { supabase } from './supabase/client';

export interface FxBar {
  date: string;
  open: number | null;
  high: number | null;
  low: number | null;
  close: number;
}

/** 美元兌新台幣最近約 1 年,由舊到新(10 分鐘重讀一次)。 */
export function useUsdTwd() {
  const fetcher = useCallback(async (): Promise<FxBar[]> => {
    const { data, error } = await supabase.from('commodity_daily').select('date, open, high, low, close').eq('symbol', 'usdtwd').order('date', { ascending: false }).limit(260);
    if (error) throw new Error(error.message);
    const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));
    return (data ?? []).map((r) => ({ date: r.date as string, open: n(r.open), high: n(r.high), low: n(r.low), close: Number(r.close) })).reverse();
  }, []);
  return usePolling(fetcher, 600_000);
}

export type FlowByDate = Map<string, Partial<Record<FlowInvestor, { buy: number; sell: number; net: number }>>>;

/** 全市場法人買賣金額最近約 1 年(新台幣元),依日期整理。 */
export function useMarketFlows() {
  const fetcher = useCallback(async (): Promise<{ dates: string[]; by: FlowByDate }> => {
    const { data, error } = await supabase.from('market_flows').select('date, investor, buy, sell, net').order('date', { ascending: false }).limit(260 * 6);
    if (error) throw new Error(error.message);
    const by: FlowByDate = new Map();
    for (const r of data ?? []) {
      const d = r.date as string;
      const m = by.get(d) ?? {};
      m[r.investor as FlowInvestor] = { buy: Number(r.buy), sell: Number(r.sell), net: Number(r.net) };
      by.set(d, m);
    }
    return { dates: [...by.keys()].sort(), by };
  }, []);
  return usePolling(fetcher, 600_000);
}
