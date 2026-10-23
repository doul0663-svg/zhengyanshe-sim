'use client';

import { useCallback } from 'react';
import { usePolling } from './hooks';
import { supabase } from './supabase/client';

/** 各資料工作最近一次成功的時間(job 名稱 → ISO 時間)。 */
export type Freshness = Map<string, string>;

/**
 * 讀取各資料最後更新時間。資料庫函式 data_freshness 還沒建立(或讀取失敗)時回傳空的 Map,
 * 畫面就只顯示「資料日」不顯示更新時間,不會報錯。5 分鐘重讀一次。
 */
export function useFreshness() {
  const fetcher = useCallback(async (): Promise<Freshness> => {
    const { data, error } = await supabase.rpc('data_freshness');
    const out: Freshness = new Map();
    if (error || !Array.isArray(data)) return out;
    for (const r of data as { job: string; finished_at: string }[]) if (r.job && r.finished_at) out.set(r.job, r.finished_at);
    return out;
  }, []);
  return usePolling(fetcher, 300_000);
}

/** 取多個工作中最新的一個時間 */
export function latestOf(fresh: Freshness | undefined, ...jobs: string[]): string | null {
  const times = jobs.map((j) => fresh?.get(j)).filter((t): t is string => !!t).sort();
  return times.at(-1) ?? null;
}

/** 台北時間 M/D HH:mm */
export function fmtUpdated(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year} ${p.month}/${p.day} ${p.hour === '24' ? '00' : p.hour}:${p.minute}`;
}
