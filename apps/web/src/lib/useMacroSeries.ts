'use client';

import { useCallback } from 'react';
import { usePolling } from './hooks';
import { supabase } from './supabase/client';

export type MacroSeriesKey = 'nfp' | 'unrate' | 'cpi_yoy' | 'cpi_core' | 'fomc';
export type MacroSeriesData = Record<MacroSeriesKey, { ref: string; value: number }[]>;

/** 載入總體經濟歷史序列(由舊到新)。每月才更新一次,30 分鐘重讀即可。 */
export function useMacroSeries() {
  const fetcher = useCallback(async (): Promise<MacroSeriesData> => {
    const { data, error } = await supabase.from('macro_series').select('series_key, ref, value').order('ref', { ascending: true }).limit(1000);
    if (error) throw new Error(error.message);
    const out: MacroSeriesData = { nfp: [], unrate: [], cpi_yoy: [], cpi_core: [], fomc: [] };
    for (const r of data ?? []) {
      const k = r.series_key as MacroSeriesKey;
      if (out[k]) out[k].push({ ref: r.ref as string, value: Number(r.value) });
    }
    return out;
  }, []);
  return usePolling(fetcher, 30 * 60_000);
}
