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

export const isStale = (q: Quote | undefined) => !!q && Date.now() - new Date(q.updated_at).getTime() > 30_000;
