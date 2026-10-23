'use client';

import { useEffect, useState } from 'react';
import { supabase } from './supabase/client';

export interface DayTradeRow {
  date: string;
  shares: number;
}
export interface SblRow {
  date: string;
  sell: number;
  balance: number;
}

/** 載入個股近 60 個交易日的當日沖銷與借券賣出(上市股,單位都是股)。盤後才變動,載入一次即可。 */
export function useShortPressure(code: string) {
  const [data, setData] = useState<{ dt: DayTradeRow[]; sbl: SblRow[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [a, b] = await Promise.all([
        supabase.from('daytrade_daily').select('date, shares').eq('code', code).order('date', { ascending: false }).limit(60),
        supabase.from('sbl_daily').select('date, sell, balance').eq('code', code).order('date', { ascending: false }).limit(60),
      ]);
      if (!alive) return;
      const err = a.error ?? b.error;
      if (err) {
        setError(err.message);
        setData({ dt: [], sbl: [] });
        return;
      }
      setData({
        dt: (a.data ?? []).map((r) => ({ date: r.date as string, shares: Number(r.shares) })).reverse(),
        sbl: (b.data ?? []).map((r) => ({ date: r.date as string, sell: Number(r.sell), balance: Number(r.balance) })).reverse(),
      });
    })();
    return () => {
      alive = false;
    };
  }, [code]);

  return { data, error };
}
