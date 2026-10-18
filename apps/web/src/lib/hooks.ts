'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase/client';

export interface Quote {
  code: string;
  price: number | null;
  prev_close: number | null;
  open: number | null;
  high: number | null;
  low: number | null;
  volume: number | null;
  bid_prices: number[];
  bid_volumes: number[];
  ask_prices: number[];
  ask_volumes: number[];
  limit_up: number | null;
  limit_down: number | null;
  quote_time: string | null;
  updated_at: string;
}

export interface Season {
  id: string;
  name: string;
  initial_cash: number;
  strict_matching: boolean;
  end_date: string;
}

export interface OrderRow {
  id: string;
  code: string;
  side: 'buy' | 'sell';
  type: 'market' | 'limit';
  limit_price: number | null;
  quantity: number;
  status: 'pending' | 'filled' | 'cancelled' | 'expired' | 'rejected';
  reason: string | null;
  tags: string[];
  created_at: string;
  filled_at: string | null;
  fill_price: number | null;
  fee: number | null;
  tax: number | null;
  reject_reason: string | null;
  stocks: { name: string } | null;
}

export interface PositionRow {
  code: string;
  quantity: number;
  avg_cost: number;
  stocks: { name: string } | null;
}

/** 以固定間隔重新抓資料(約 3 秒);元件卸載時自動停止。 */
export function usePolling<T>(fetcher: () => Promise<T>, intervalMs: number, enabled = true) {
  const [data, setData] = useState<T | undefined>();
  const [error, setError] = useState<string | null>(null);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const reload = useCallback(async () => {
    try {
      setData(await fetcherRef.current());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    reload();
    const id = setInterval(reload, intervalMs);
    return () => clearInterval(id);
  }, [reload, intervalMs, enabled]);

  return { data, error, reload };
}

export function useQuotes(codes: string[], intervalMs = 3000) {
  const key = [...codes].sort().join(',');
  return usePolling(
    async () => {
      const list = key ? key.split(',') : [];
      if (list.length === 0) return new Map<string, Quote>();
      const { data, error } = await supabase.from('quotes_live').select('*').in('code', list);
      if (error) throw error;
      return new Map((data as Quote[]).map((q) => [q.code, q]));
    },
    intervalMs,
    true,
  );
}

/** 取得(必要時建立)目前賽季的帳戶。 */
export function useAccount() {
  const [state, setState] = useState<{
    accountId: string | null;
    season: Season | null;
    error: string | null;
    loading: boolean;
  }>({ accountId: null, season: null, error: null, loading: true });

  useEffect(() => {
    (async () => {
      const { data: id, error } = await supabase.rpc('join_active_season');
      if (error) {
        setState({ accountId: null, season: null, error: error.message, loading: false });
        return;
      }
      const { data: acc } = await supabase.from('accounts').select('season_id').eq('id', id).single();
      const { data: season } = await supabase
        .from('seasons')
        .select('id, name, initial_cash, strict_matching, end_date')
        .eq('id', acc?.season_id)
        .single();
      setState({ accountId: id as string, season: season as Season | null, error: null, loading: false });
    })();
  }, []);

  const cash = usePolling(
    async () => {
      const { data, error } = await supabase.from('accounts').select('cash').eq('id', state.accountId!).single();
      if (error) throw error;
      return Number(data.cash);
    },
    3000,
    !!state.accountId,
  );

  return { ...state, cash: cash.data, reloadCash: cash.reload };
}

export function usePositions(accountId: string | null) {
  return usePolling(
    async () => {
      const { data, error } = await supabase
        .from('positions')
        .select('code, quantity, avg_cost, stocks(name)')
        .eq('account_id', accountId!)
        .order('code');
      if (error) throw error;
      return (data as unknown as PositionRow[]).map((p) => ({
        ...p,
        quantity: Number(p.quantity),
        avg_cost: Number(p.avg_cost),
      }));
    },
    3000,
    !!accountId,
  );
}

export function useOrders(accountId: string | null, opts: { pendingOnly?: boolean; code?: string; limit?: number } = {}) {
  const { pendingOnly, code, limit = 100 } = opts;
  return usePolling(
    async () => {
      let q = supabase
        .from('orders')
        .select('*, stocks(name)')
        .eq('account_id', accountId!)
        .order('created_at', { ascending: false })
        .limit(limit);
      if (pendingOnly) q = q.eq('status', 'pending');
      if (code) q = q.eq('code', code);
      const { data, error } = await q;
      if (error) throw error;
      return data as unknown as OrderRow[];
    },
    3000,
    !!accountId,
  );
}

/** 報價是否過舊(盤中超過 30 秒沒更新)。 */
export const isStale = (q: Quote | undefined) => !!q && Date.now() - new Date(q.updated_at).getTime() > 30_000;
