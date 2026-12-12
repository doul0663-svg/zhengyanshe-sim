'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { fmtYmd } from '@/lib/format';
import { expectedTwDate } from '@/lib/expectedDate';
import { supabase } from '@/lib/supabase/client';

interface Health {
  level: 'ok' | 'warn' | 'bad';
  barsDate: string | null;
  failed: number;
}

/**
 * 管理員專用的資料狀態小點(只在頁首給管理員看):日 K 有沒有跟上最新交易日、最近有沒有還沒恢復的失敗工作。
 * 細節在「系統狀態」頁;社員看不到這個點。
 */
export function AdminHealthDot() {
  const [h, setH] = useState<Health | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [bars, jobs] = await Promise.all([
        supabase.from('daily_bars').select('date').eq('code', '2330').order('date', { ascending: false }).limit(1),
        supabase.from('job_runs').select('job, status, started_at').order('started_at', { ascending: false }).limit(200),
      ]);
      if (!alive) return;
      const barsDate = (bars.data?.[0]?.date as string | undefined) ?? null;
      const byJob = new Map<string, { ok?: string; fail?: string }>();
      for (const j of (jobs.data ?? []) as { job: string; status: string; started_at: string }[]) {
        const e = byJob.get(j.job) ?? {};
        if (j.status === 'success' && !e.ok) e.ok = j.started_at;
        if (j.status === 'failed' && !e.fail) e.fail = j.started_at;
        byJob.set(j.job, e);
      }
      const failed = [...byJob.values()].filter((e) => e.fail && (!e.ok || e.fail > e.ok)).length;
      const behind = !barsDate || barsDate < expectedTwDate(15);
      setH({ level: behind && failed > 0 ? 'bad' : behind || failed > 0 ? 'warn' : 'ok', barsDate, failed });
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (!h) return null;
  const cls = h.level === 'ok' ? 'bg-down' : h.level === 'warn' ? 'bg-amber-500' : 'bg-up';
  const text = h.level === 'ok' ? '資料正常' : h.level === 'warn' ? '資料注意' : '資料異常';
  const title = `日 K 最新 ${h.barsDate ? fmtYmd(h.barsDate) : '—'}${h.failed > 0 ? `；${h.failed} 項工作最近失敗尚未恢復` : ''}。點一下看系統狀態`;
  return (
    <Link href="/admin/status" title={title} aria-label={`${text}。${title}`} className="inline-flex min-h-10 items-center gap-1.5 rounded-md px-2 text-body-sm text-ink-soft hover:bg-paper">
      <span className={`h-2.5 w-2.5 rounded-full ${cls}`} aria-hidden="true" />
      <span className="sr-only">{text}</span>
    </Link>
  );
}
