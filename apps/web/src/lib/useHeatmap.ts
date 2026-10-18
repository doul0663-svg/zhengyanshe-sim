'use client';

import { useCallback } from 'react';
import { decodeHeat, type HeatRow, type HeatStock } from '@zys/shared';
import { usePolling } from './hooks';
import { supabase } from './supabase/client';

export interface HeatmapData {
  date: string;
  computedAt: string;
  stocks: HeatStock[];
}

/** 載入最新一天的全市場熱力圖資料(盤後才更新,10 分鐘重讀一次)。沒有資料時 data 為 null。 */
export function useHeatmap() {
  const fetcher = useCallback(async (): Promise<HeatmapData | null> => {
    const { data, error } = await supabase.from('market_heatmap').select('date, stocks, computed_at').order('date', { ascending: false }).limit(1);
    if (error) throw new Error(error.message);
    const r = data?.[0];
    if (!r) return null;
    return { date: r.date as string, computedAt: r.computed_at as string, stocks: decodeHeat(r.stocks as HeatRow[]) };
  }, []);
  return usePolling(fetcher, 600_000);
}
