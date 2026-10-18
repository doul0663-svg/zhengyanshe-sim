'use client';

import { useCallback } from 'react';
import { usePolling } from './hooks';
import { supabase } from './supabase/client';

export type MacroSeriesKey = 'nfp' | 'unrate' | 'cpi_yoy' | 'cpi_core' | 'fomc';
export type MacroSeriesData = Record<MacroSeriesKey, { ref: string; value: number }[]>;

export interface MacroSeriesResult {
  series: MacroSeriesData;
  /** 歷史序列最後一次更新的時間(ISO) */
  updatedAt: string | null;
}

/** 載入總體經濟歷史序列(由舊到新)。每月才更新一次,30 分鐘重讀即可。 */
export function useMacroSeries() {
  const fetcher = useCallback(async (): Promise<MacroSeriesResult> => {
    const { data, error } = await supabase.from('macro_series').select('series_key, ref, value, updated_at').order('ref', { ascending: true }).limit(1000);
    if (error) throw new Error(error.message);
    const series: MacroSeriesData = { nfp: [], unrate: [], cpi_yoy: [], cpi_core: [], fomc: [] };
    let updatedAt: string | null = null;
    for (const r of data ?? []) {
      const k = r.series_key as MacroSeriesKey;
      if (series[k]) series[k].push({ ref: r.ref as string, value: Number(r.value) });
      const u = r.updated_at as string | null;
      if (u && (!updatedAt || u > updatedAt)) updatedAt = u;
    }
    return { series, updatedAt };
  }, []);
  return usePolling(fetcher, 30 * 60_000);
}
