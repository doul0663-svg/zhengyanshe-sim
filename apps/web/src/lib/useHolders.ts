'use client';

import { useEffect, useState } from 'react';
import { supabase } from './supabase/client';

export interface HolderRow {
  date: string;
  big1000: number;
  big400: number;
  retail: number | null;
  holders: number;
}

/** 載入個股的集保股權分散(每週一筆,由舊到新)。每週五公布,載入一次即可。 */
export function useHolders(code: string) {
  const [rows, setRows] = useState<HolderRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data, error: err } = await supabase.from('holders_weekly').select('data_date, big1000, big400, retail, holders').eq('code', code).order('data_date', { ascending: false }).limit(110);
      if (!alive) return;
      if (err) {
        setError(err.message);
        setRows([]);
        return;
      }
      setRows(
        (data ?? [])
          .map((r) => ({ date: r.data_date as string, big1000: Number(r.big1000), big400: Number(r.big400), retail: r.retail === null ? null : Number(r.retail), holders: Number(r.holders) }))
          .reverse(),
      );
    })();
    return () => {
      alive = false;
    };
  }, [code]);

  return { rows, error };
}
