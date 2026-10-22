'use client';

import { useMemo, useState } from 'react';
import { usePolling } from '@/lib/hooks';
import { supabase } from '@/lib/supabase/client';

interface Ev {
  key: string;
  title: string;
  at: string;
  importance: number;
}

type Filter = 'all' | 'earn' | 'econ';

const WD = ['日', '一', '二', '三', '四', '五', '六'];
const tpeiParts = (iso: string) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false, weekday: 'short' }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]),
  );
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour === '24' ? '00' : p.hour}:${p.minute}` };
};
const dayLabel = (d: string, today: string) => {
  const diff = Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  const base = `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}(${WD[new Date(`${d}T00:00:00Z`).getUTCDay()]})`;
  return diff === 0 ? `${base} 今天` : diff === 1 ? `${base} 明天` : base;
};

/** 數據行事曆:美國科技大廠財報日期與重要美國經濟數據公布日期(台北時間)。每 10 分鐘重讀一次。 */
export function DataCalendar() {
  const [filter, setFilter] = useState<Filter>('all');
  const { data, error } = usePolling(async (): Promise<Ev[]> => {
    const from = new Date(Date.now() - 6 * 3_600_000).toISOString();
    const to = new Date(Date.now() + 45 * 86_400_000).toISOString();
    const { data: rows, error: err } = await supabase.from('macro_events').select('event_key, title, release_at, importance').gte('release_at', from).lte('release_at', to).order('release_at');
    if (err) throw new Error(err.message);
    return (rows ?? []).map((r) => ({ key: r.event_key as string, title: r.title as string, at: r.release_at as string, importance: Number(r.importance) }));
  }, 600_000);

  const today = tpeiParts(new Date().toISOString()).date;
  const groups = useMemo(() => {
    const m = new Map<string, Ev[]>();
    for (const e of data ?? []) {
      const isEarn = e.key.startsWith('earn:');
      if ((filter === 'earn' && !isEarn) || (filter === 'econ' && isEarn)) continue;
      // 時間未定的財報只知道美國日期,放在那一天(用事件代碼裡的日期,不用換算後的台北時間)
      const unknown = isEarn && e.title.includes('時間未定');
      const day = unknown ? e.key.split(':')[2]! : tpeiParts(e.at).date;
      (m.get(day) ?? m.set(day, []).get(day)!).push(e);
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [data, filter]);

  const chip = (k: Filter, label: string) => (
    <button key={k} onClick={() => setFilter(k)} aria-pressed={filter === k} className={`rounded-md border px-3 py-1 text-sm ${filter === k ? 'border-brand bg-brand text-white' : 'border-line bg-white text-ink-soft hover:bg-paper'}`}>
      {label}
    </button>
  );

  return (
    <section className="card p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">數據行事曆</h2>
        <div className="flex gap-1">{[chip('all', '全部'), chip('earn', '美國大廠財報'), chip('econ', '重要經濟數據')]}</div>
      </div>
      {error ? (
        <p className="text-sm text-amber-700">行事曆讀取失敗:{error}</p>
      ) : !data ? (
        <p className="text-sm text-ink-faint">載入中…</p>
      ) : groups.length === 0 ? (
        <p className="text-sm text-ink-soft">未來 45 天沒有這一類的事件。</p>
      ) : (
        <div className="max-h-96 space-y-3 overflow-y-auto pr-1">
          {groups.map(([day, evs]) => (
            <div key={day}>
              <p className="mb-1 text-xs font-bold text-ink-soft">{dayLabel(day, today)}</p>
              <ul className="divide-y divide-line/60 rounded-md border border-line/70">
                {evs.map((e) => {
                  const isEarn = e.key.startsWith('earn:');
                  const unknown = isEarn && e.title.includes('時間未定');
                  return (
                    <li key={`${e.key}|${e.at}`} className="flex items-center gap-3 px-3 py-2 text-sm">
                      <span className="num w-24 shrink-0 text-xs text-ink-soft">{unknown ? '時間未定' : `${tpeiParts(e.at).time}(台北)`}</span>
                      <span className={`shrink-0 rounded px-1.5 py-0.5 text-xs ${isEarn ? 'bg-blue-50 text-brand' : e.key.includes('fomc') ? 'bg-amber-100 text-amber-800' : 'bg-paper text-ink-soft'}`}>{isEarn ? '財報' : e.key.includes('fomc') ? '利率' : '數據'}</span>
                      <span className="min-w-0 flex-1">
                        {e.importance >= 3 && <span className="mr-1 text-amber-500">★</span>}
                        {e.title}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
      <p className="mt-3 text-xs leading-relaxed text-ink-faint">
        ★ 是高重要性。時間為台北時間,美國夏令與冬令時間切換時會差 1 小時。經濟數據日期來自美國勞工統計局與聯準會公布的時程;財報日期來自 Nasdaq 財報日曆(第三方,非官方),公司可能更改日期,財報通常在美股收盤後(台北清晨)發布,請以公司公告為準。台股的數據行事曆暫不提供。
      </p>
    </section>
  );
}
