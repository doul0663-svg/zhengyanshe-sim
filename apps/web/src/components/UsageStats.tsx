'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase/client';

/**
 * 管理員專用：使用情況（只有整體數字，看不到是誰）。資料來自 SQL 33 的 usage_stats()。
 * 每位會員每天第一次打開網站會記一筆（app/(app)/layout.tsx 的 touch_active）。
 */
type Stats = {
  today: string;
  members: number;
  daily: { day: string; n: number }[];
  active7: number;
  active30: number;
  cohorts: { week: string; size: number; back: { k: number; n: number }[] }[];
};

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const pctOf = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);

export function UsageStats() {
  const [s, setS] = useState<Stats | null | 'na'>(null);
  useEffect(() => {
    supabase.rpc('usage_stats').then(({ data, error }) => setS(error || !data ? 'na' : (data as Stats)));
  }, []);

  if (s === null) return <section className="card p-5"><div className="sk-line w-1/2" /></section>;
  if (s === 'na')
    return (
      <section className="card p-5">
        <h2 className="mb-2 text-h2">使用情況</h2>
        <p className="text-body-sm text-ink-soft">還讀不到使用紀錄（需要先執行 SQL 33）。</p>
      </section>
    );

  // 近 30 天，每天都列出來（沒人來的日子是 0）
  const counts = new Map(s.daily.map((d) => [d.day, d.n]));
  const days = Array.from({ length: 30 }, (_, i) => addDays(s.today, i - 29));
  const max = Math.max(1, ...days.map((d) => counts.get(d) ?? 0));
  const todayN = counts.get(s.today) ?? 0;
  // 維持率表：最多看 8 週
  const thisWeekStart = (() => {
    const t = new Date(`${s.today}T00:00:00Z`);
    return addDays(s.today, -((t.getUTCDay() + 6) % 7));
  })();
  const weeksSince = (w: string) => Math.round((Date.parse(thisWeekStart) - Date.parse(w)) / (7 * 86_400_000));
  const cohorts = s.cohorts.filter((c) => weeksSince(c.week) <= 12).reverse();
  const cols = Math.min(8, Math.max(1, ...cohorts.map((c) => weeksSince(c.week) + 1)));

  const kpis: [string, string, string?][] = [
    ['會員', `${s.members}`],
    ['今天來過', `${todayN}`, `${pctOf(todayN, s.members)}%`],
    ['近 7 天來過', `${s.active7}`, `${pctOf(s.active7, s.members)}%`],
    ['近 30 天來過', `${s.active30}`, `${pctOf(s.active30, s.members)}%`],
  ];

  return (
    <section className="card space-y-5 p-5">
      <div>
        <h2 className="text-h2">使用情況</h2>
        <p className="mt-1 text-caption text-ink-mute">每位會員每天第一次打開網站時記一筆，只顯示整體人數，看不到是誰。2026 12/16 以前只補得回註冊日與最後一次輸入密碼登入的日子，所以早期的數字會偏低。</p>
      </div>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {kpis.map(([label, v, sub]) => (
          <div key={label} className="rounded-lg bg-sunken px-3 py-2">
            <dt className="text-caption text-ink-mute">{label}</dt>
            <dd className="num text-xl font-bold text-ink">
              {v}
              {sub && <span className="ml-1.5 text-body-sm font-normal text-ink-mute">{sub}</span>}
            </dd>
          </div>
        ))}
      </dl>

      <div>
        <h3 className="mb-2 text-body font-bold text-ink">近 30 天每天幾個人來</h3>
        <div className="flex h-28 items-end gap-[3px]" role="img" aria-label={`近 30 天每天來的人數，最多 ${max} 人`}>
          {days.map((d) => {
            const n = counts.get(d) ?? 0;
            return (
              <div key={d} className="flex h-full min-w-0 flex-1 flex-col justify-end" title={`${md(d)}：${n} 人`}>
                {n > 0 && <span className="num mb-0.5 text-center text-[10px] leading-none text-ink-mute">{n}</span>}
                <div className={`rounded-t-sm ${d === s.today ? 'bg-brand' : 'bg-brand/50'}`} style={{ height: `${(n / max) * 80}%`, minHeight: n ? 2 : 0 }} />
              </div>
            );
          })}
        </div>
        <div className="num mt-1 flex justify-between text-caption text-ink-mute">
          <span>{md(days[0]!)}</span>
          <span>{md(days[14]!)}</span>
          <span>今天 {md(s.today)}</span>
        </div>
      </div>

      <div>
        <h3 className="text-body font-bold text-ink">維持率：註冊之後還會回來嗎？</h3>
        <p className="mb-2 mt-1 text-caption text-ink-mute">依註冊的那一週分組。「第 0 週」是註冊那週，「第 1 週」是下一週，以此類推；格子裡是那一週至少來過一次的比例。</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[28rem] text-body-sm">
            <thead>
              <tr className="border-b border-line text-left text-caption text-ink-mute">
                <th className="py-2 font-normal">註冊週</th>
                <th className="text-right font-normal">人數</th>
                {Array.from({ length: cols }, (_, k) => (
                  <th key={k} className="text-center font-normal">
                    第 {k} 週
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cohorts.map((c) => {
                const back = new Map(c.back.map((b) => [b.k, b.n]));
                const span = weeksSince(c.week);
                return (
                  <tr key={c.week} className="border-b border-line/60">
                    <td className="num py-2">{md(c.week)} 那週</td>
                    <td className="num text-right">{c.size}</td>
                    {Array.from({ length: cols }, (_, k) => {
                      if (k > span) return <td key={k} />;
                      const p = pctOf(back.get(k) ?? 0, c.size);
                      return (
                        <td key={k} className="px-0.5 py-1 text-center">
                          <span className="num block rounded px-1 py-1" style={{ background: `rgb(var(--brand) / ${0.08 + (p / 100) * 0.55})` }}>
                            {p}%
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-caption text-ink-mute">看法：同一列從左往右，數字掉得越慢越好。最右邊那格是「這週到目前為止」，週還沒過完，數字會偏低。</p>
      </div>
    </section>
  );
}
