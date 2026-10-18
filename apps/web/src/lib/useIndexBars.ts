'use client';

import { useEffect, useState } from 'react';
import { supabase } from './supabase/client';

export interface IndexClose {
  date: string;
  close: number;
}

/** 載入加權指數最近約一年的收盤價(由舊到新)。盤後才變動,載入一次即可;失敗時 error 有訊息、data 為空陣列。 */
export function useIndexBars() {
  const [data, setData] = useState<IndexClose[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data: rows, error: err } = await supabase.from('index_daily').select('date, close').order('date', { ascending: false }).limit(300);
      if (!alive) return;
      if (err) {
        setError(err.message);
        setData([]);
        return;
      }
      setData((rows ?? []).map((r) => ({ date: r.date as string, close: Number(r.close) })).reverse());
    })();
    return () => {
      alive = false;
    };
  }, []);

  return { data, error };
}
