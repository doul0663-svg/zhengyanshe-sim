'use client';

import { useCallback } from 'react';
import { OIL_SERIES, TREASURY_TENORS, type OilKey, type TreasuryKey } from '@zys/shared';
import { usePolling } from './hooks';
import { supabase } from './supabase/client';

export interface OilBar {
  date: string;
  open: number | null;
  high: number | null;
  low: number | null;
  close: number;
}
export type OilData = Record<OilKey, OilBar[]>;

const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));

/** 載入四條原油資料(WTI/布蘭特 × 期貨/現貨)最近約 1 年,由舊到新。10 分鐘重讀一次。 */
export function useOil() {
  const fetcher = useCallback(async (): Promise<OilData> => {
    const results = await Promise.all(OIL_SERIES.map((s) => supabase.from('commodity_daily').select('date, open, high, low, close').eq('symbol', s.key).order('date', { ascending: false }).limit(260)));
    const err = results.find((r) => r.error)?.error;
    if (err) throw new Error(err.message);
    const out = {} as OilData;
    OIL_SERIES.forEach((s, i) => {
      out[s.key] = (results[i]!.data ?? []).map((r) => ({ date: r.date as string, open: n(r.open), high: n(r.high), low: n(r.low), close: Number(r.close) })).reverse();
    });
    return out;
  }, []);
  return usePolling(fetcher, 600_000);
}

export interface GoldData {
  gold: OilBar[];
  /** 美元兌新台幣收盤(換算新台幣金價用) */
  usdtwd: { date: string; close: number }[];
}

/** 載入黃金期貨與美元兌新台幣最近約 1 年,由舊到新。10 分鐘重讀一次。 */
export function useGold() {
  const fetcher = useCallback(async (): Promise<GoldData> => {
    const [g, fx] = await Promise.all([
      supabase.from('commodity_daily').select('date, open, high, low, close').eq('symbol', 'gold_fut').order('date', { ascending: false }).limit(260),
      supabase.from('commodity_daily').select('date, close').eq('symbol', 'usdtwd').order('date', { ascending: false }).limit(330),
    ]);
    const err = g.error ?? fx.error;
    if (err) throw new Error(err.message);
    return {
      gold: (g.data ?? []).map((r) => ({ date: r.date as string, open: n(r.open), high: n(r.high), low: n(r.low), close: Number(r.close) })).reverse(),
      usdtwd: (fx.data ?? []).map((r) => ({ date: r.date as string, close: Number(r.close) })).reverse(),
    };
  }, []);
  return usePolling(fetcher, 600_000);
}

export interface YieldPoint {
  date: string;
  value: number;
}
export type TreasuryData = Record<TreasuryKey, YieldPoint[]>;

/** 載入美國公債各天期殖利率最近約 1 年,由舊到新。10 分鐘重讀一次。 */
export function useTreasury() {
  const fetcher = useCallback(async (): Promise<TreasuryData> => {
    const results = await Promise.all(TREASURY_TENORS.map((t) => supabase.from('treasury_yields').select('date, yield').eq('tenor', t.key).order('date', { ascending: false }).limit(260)));
    const err = results.find((r) => r.error)?.error;
    if (err) throw new Error(err.message);
    const out = {} as TreasuryData;
    TREASURY_TENORS.forEach((t, i) => {
      out[t.key] = (results[i]!.data ?? []).map((r) => ({ date: r.date as string, value: Number(r.yield) })).reverse();
    });
    return out;
  }, []);
  return usePolling(fetcher, 600_000);
}
