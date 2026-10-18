'use client';

import { useCallback } from 'react';
import { US_INDICES, type UsBar, type UsIndexKey } from '@zys/shared';
import { usePolling } from './hooks';
import { supabase } from './supabase/client';

export type UsIndexData = Record<UsIndexKey, UsBar[]>;

/** 載入四個美股指數最近約 1 年的日 K(由舊到新)。美股收盤後才更新,10 分鐘重讀一次。 */
export function useUsIndices() {
  const fetcher = useCallback(async (): Promise<UsIndexData> => {
    const results = await Promise.all(
      US_INDICES.map((i) => supabase.from('us_index_daily').select('date, open, high, low, close').eq('symbol', i.key).order('date', { ascending: false }).limit(260)),
    );
    const err = results.find((r) => r.error)?.error;
    if (err) throw new Error(err.message);
    const out = {} as UsIndexData;
    US_INDICES.forEach((i, k) => {
      out[i.key] = (results[k]!.data ?? [])
        .map((r) => ({ date: r.date as string, open: Number(r.open), high: Number(r.high), low: Number(r.low), close: Number(r.close) }))
        .reverse();
    });
    return out;
  }, []);
  return usePolling(fetcher, 600_000);
}
