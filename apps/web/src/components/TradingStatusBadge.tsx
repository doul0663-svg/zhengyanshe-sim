'use client';

import { useEffect, useState } from 'react';
import { fmtYmd } from '@/lib/format';

interface Status {
  notice: { date: string; text: string } | null;
  punish: { start: string; end: string; reason: string; measure: string } | null;
}

/** 注意股票、處置股票標示(放在股價旁邊);處置會寫出處置期間與結束日期。 */
export function TradingStatusBadge({ code }: { code: string }) {
  const [s, setS] = useState<Status | null>(null);
  useEffect(() => {
    let alive = true;
    void fetch(`/api/stock-status?code=${encodeURIComponent(code)}`)
      .then((r) => (r.ok ? (r.json() as Promise<Status>) : null))
      .then((j) => alive && setS(j))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [code]);
  if (!s || (!s.notice && !s.punish)) return null;
  return (
    <div className="flex flex-col items-end gap-1.5">
      {s.punish && (
        <span className="rounded-md bg-red-600 px-2.5 py-1 text-body-sm font-medium leading-5 text-white" title={`${s.punish.reason}${s.punish.measure ? `;${s.punish.measure}` : ''}`}>
          處置股票・{fmtYmd(s.punish.start)} 至 {fmtYmd(s.punish.end)} 結束{s.punish.measure ? `(${s.punish.measure})` : ''}
        </span>
      )}
      {s.notice && (
        <span className="rounded-md bg-amber-500 px-2.5 py-1 text-body-sm font-medium leading-5 text-white" title={s.notice.text}>
          注意股票・{fmtYmd(s.notice.date)} 公布
        </span>
      )}
    </div>
  );
}
