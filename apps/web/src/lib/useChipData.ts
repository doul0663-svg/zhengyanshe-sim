'use client';

import { useEffect, useState } from 'react';
import { chipSignals, chipSummary, type ChipRow, type ChipSummary, type Signal } from '@zys/shared';
import { supabase } from './supabase/client';

export interface ChipData {
  rows: ChipRow[];
  summary: ChipSummary | null;
  signals: Signal[];
  /** 日期 → 成交量(張),算法人占成交量比例用 */
  volume: Map<string, number>;
}

const N = 260;
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

/** 載入個股的三大法人、融資融券資料,並用 shared 的規則算出摘要與籌碼訊號(盤後才會變動,不輪詢)。 */
export function useChipData(code: string) {
  const [data, setData] = useState<ChipData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    (async () => {
      const [c, b] = await Promise.all([
        supabase.from('chips_daily').select('date, foreign_net, trust_net, dealer_net, margin_balance, short_balance').eq('code', code).order('date', { ascending: false }).limit(N),
        supabase.from('daily_bars').select('date, close, volume').eq('code', code).order('date', { ascending: false }).limit(N),
      ]);
      if (!alive) return;
      const err = c.error ?? b.error;
      if (err) {
        setError(err.message);
        setLoading(false);
        return;
      }
      const rows: ChipRow[] = (c.data ?? [])
        .map((r) => ({
          date: r.date as string,
          foreign: num(r.foreign_net),
          trust: num(r.trust_net),
          dealer: num(r.dealer_net),
          margin: num(r.margin_balance),
          short: num(r.short_balance),
        }))
        .reverse();
      const close = new Map((b.data ?? []).map((r) => [r.date as string, Number(r.close)]));
      const volume = new Map((b.data ?? []).map((r) => [r.date as string, Number(r.volume)]));
      setData({ rows, summary: chipSummary(rows), signals: chipSignals(rows, close), volume });
      setError(null);
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [code]);

  return { data, error, loading };
}
