'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase/client';

/** 自選股:每個使用者自己的清單(資料表 watchlist,只有本人讀得到)。codes 為 null 代表還在載入。 */
export function useWatchlist() {
  const [codes, setCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const { data, error: err } = await supabase.from('watchlist').select('code').order('created_at');
    if (err) {
      setError(err.message);
      setCodes([]);
      return;
    }
    setError(null);
    setCodes((data ?? []).map((r) => r.code as string));
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const toggle = useCallback(
    async (code: string) => {
      if (codes?.includes(code)) {
        await supabase.from('watchlist').delete().eq('code', code);
      } else {
        const { data: u } = await supabase.auth.getUser();
        if (u.user) await supabase.from('watchlist').insert({ user_id: u.user.id, code });
      }
      await reload();
    },
    [codes, reload],
  );

  return { codes, error, toggle, reload };
}
