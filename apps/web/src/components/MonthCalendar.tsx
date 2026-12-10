'use client';

import { useEffect, useMemo, useState, useRef } from 'react';
import { supabase } from '@/lib/supabase/client';

interface Ev {
  key: string;
  title: string;
  at: string;
  importance: number;
}
interface Item {
  cat: string;
  chip: string;
  tone: 'econ' | 'fomc' | 'earn' | 'tw';
  time: string;
  /** 有明確時間的事件的 UTC ISO;全天事件為 null */
  at: string | null;
  title: string;
  star: boolean;
}

/** 美國大廠(與 earnings-calendar.ts 追蹤清單一致) */
const COMPANIES: [string, string][] = [
  ['AAPL', '蘋果'], ['MSFT', '微軟'], ['GOOGL', 'Alphabet'], ['AMZN', '亞馬遜'], ['META', 'Meta'], ['NVDA', '輝達'], ['TSLA', '特斯拉'],
  ['AVGO', '博通'], ['AMD', '超微'], ['INTC', '英特爾'], ['MU', '美光'], ['QCOM', '高通'], ['ORCL', '甲骨文'], ['NFLX', '網飛'], ['CRM', 'Salesforce'],
  ['CSCO', '思科'], ['AMAT', '應用材料'], ['LRCX', '科林研發'], ['KLAC', '科磊'], ['SMCI', '美超微'], ['DELL', '戴爾'], ['ARM', 'Arm'], ['PLTR', 'Palantir'],
  ['TSM', '台積電 ADR'], ['ASML', '艾司摩爾'], ['SPCX', 'SpaceX'],
];
const ECON: { id: string; label: string; hint: string }[] = [
  { id: 'jobs', label: '就業（非農、失業率）', hint: '每月第一個週五左右' },
  { id: 'cpi', label: '通膨 CPI / 核心 CPI', hint: '每月中旬' },
  { id: 'pce', label: 'PCE 物價（個人所得與支出）', hint: '聯準會最重視的通膨指標，每月月底' },
  { id: 'gdp', label: 'GDP（初估、二次、三次估值）', hint: '每季一次，各分三次公布' },
  { id: 'fomc', label: 'FOMC 利率決策', hint: '聯準會每年 8 次' },
];
const TW: { id: string; label: string; hint: string }[] = [
  { id: 'tw_rev', label: '月營收申報截止日', hint: '每月 10 日前，法定期限' },
];
const DEFAULT_SEL = ['jobs', 'cpi', 'pce', 'gdp', 'fomc', 'tw_rev'];
const STORE = 'zys-cal-sel';
const WD = ['日', '一', '二', '三', '四', '五', '六'];
const TONE = {
  econ: 'bg-sunken text-ink-soft',
  fomc: 'bg-warn-soft text-warn',
  earn: 'bg-brand-soft text-brand',
  tw: 'bg-down-soft text-down-ink',
} as const;

const DOT = { econ: 'bg-slate-500', fomc: 'bg-amber-500', earn: 'bg-blue-500', tw: 'bg-emerald-500' } as const;
const pad = (n: number) => String(n).padStart(2, '0');
const tpe = (iso: string) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]),
  );
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour === '24' ? '00' : p.hour}:${p.minute}` };
};

function classify(e: Ev): { date: string; item: Item } | null {
  const k = e.key;
  const t = tpe(e.at);
  const star = e.importance >= 3;
  const mk = (cat: string, chip: string, tone: Item['tone']): { date: string; item: Item } => ({ date: t.date, item: { cat, chip, tone, time: `${t.time}（台北）`, at: e.at, title: e.title, star } });
  if (k.startsWith('us_nfp:')) return mk('jobs', '非農', 'econ');
  if (k.startsWith('us_unrate:')) return mk('jobs', '失業率', 'econ');
  if (k.startsWith('us_cpi_yoy:')) return mk('cpi', 'CPI', 'econ');
  if (k.startsWith('us_cpi_core:')) return mk('cpi', '核心 CPI', 'econ');
  if (k.startsWith('us_pce:')) return mk('pce', 'PCE', 'econ');
  if (k.startsWith('us_gdp:')) return mk('gdp', k.endsWith('adv') ? 'GDP 初估' : k.endsWith('2nd') ? 'GDP 二次' : 'GDP 三次', 'econ');
  if (k.startsWith('us_fomc:')) return mk('fomc', 'FOMC', 'fomc');
  if (k.startsWith('earn:')) {
    const [, sym, day] = k.split(':');
    const unknown = e.title.includes('時間未定');
    const r = mk(`earn:${sym}`, `${sym} 財報`, 'earn');
    if (unknown && day) r.date = day;
    if (unknown) { r.item.time = '時間未定'; r.item.at = null; }
    return r;
  }
  return null;
}

/** 台股月營收法定申報期限(次月 10 日前),依顯示的月份自行產生 */
function twDeadlines(from: Date, to: Date): { date: string; item: Item }[] {
  const out: { date: string; item: Item }[] = [];
  for (let t = from.getTime(); t <= to.getTime(); t += 86_400_000) {
    const d = new Date(t).toISOString().slice(0, 10);
    const md = d.slice(5);
    if (md.endsWith('-10')) {
      const prev = new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 2, 1)).getUTCMonth() + 1;
      out.push({ date: d, item: { cat: 'tw_rev', chip: '月營收截止', tone: 'tw', time: '全天', at: null, title: `上市櫃公司 ${prev} 月營收申報截止（法定期限，各公司實際公布日可能更早）`, star: false } });
    }
  }
  return out;
}

const ymd = (d: string) => d.replace(/-/g, '');
const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
const addDay = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** Google 行事曆「新增事件」連結(單一事件) */
function googleLink(date: string, it: Item): string {
  const dates = it.at ? `${stamp(it.at)}/${stamp(new Date(Date.parse(it.at) + 30 * 60_000).toISOString())}` : `${ymd(date)}/${ymd(addDay(date, 1))}`;
  const q = new URLSearchParams({ action: 'TEMPLATE', text: it.title, dates, details: '來自 K 線氣象台的數據行事曆（時間以官方公告為準）' });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}
/** 月曆版數據行事曆:勾選想看的項目,月曆上就只出現那些。 */
export function MonthCalendar() {
  const now = new Date();
  const todayStr = tpe(now.toISOString()).date;
  const [ym, setYm] = useState({ y: Number(todayStr.slice(0, 4)), m: Number(todayStr.slice(5, 7)) });
  const [sel, setSel] = useState<Set<string>>(new Set(DEFAULT_SEL));
  const [events, setEvents] = useState<Ev[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [day, setDay] = useState<string>(todayStr);
  const [panel, setPanel] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORE);
      if (raw) setSel(new Set(JSON.parse(raw) as string[]));
    } catch {
      /* 沒有儲存空間就用預設 */
    }
  }, []);
  const save = (next: Set<string>) => {
    setSel(next);
    try {
      localStorage.setItem(STORE, JSON.stringify([...next]));
    } catch {
      /* ignore */
    }
  };
  const toggle = (id: string) => {
    const n = new Set(sel);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    save(n);
  };
  const setMany = (ids: string[], on: boolean) => {
    const n = new Set(sel);
    for (const id of ids) {
      if (on) n.add(id);
      else n.delete(id);
    }
    save(n);
  };

  // 月曆範圍:該月第一天所在週的週日 ~ 最後一天所在週的週六
  const first = new Date(Date.UTC(ym.y, ym.m - 1, 1));
  const gridStart = new Date(first.getTime() - first.getUTCDay() * 86_400_000);
  const last = new Date(Date.UTC(ym.y, ym.m, 0));
  const gridEnd = new Date(last.getTime() + (6 - last.getUTCDay()) * 86_400_000);
  const days: string[] = [];
  for (let t = gridStart.getTime(); t <= gridEnd.getTime(); t += 86_400_000) days.push(new Date(t).toISOString().slice(0, 10));

  useEffect(() => {
    let alive = true;
    setEvents(null);
    const from = new Date(gridStart.getTime() - 86_400_000).toISOString();
    const to = new Date(gridEnd.getTime() + 2 * 86_400_000).toISOString();
    void (async () => {
      const { data, error: err } = await supabase.from('macro_events').select('event_key, title, release_at, importance').gte('release_at', from).lte('release_at', to).order('release_at');
      if (!alive) return;
      if (err) setError(err.message);
      else {
        setError(null);
        setEvents((data ?? []).map((r) => ({ key: r.event_key as string, title: r.title as string, at: r.release_at as string, importance: Number(r.importance) })));
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ym.y, ym.m]);

  const byDay = useMemo(() => {
    const m = new Map<string, Item[]>();
    const all = [...(events ?? []).map(classify).filter((x): x is { date: string; item: Item } => !!x), ...twDeadlines(gridStart, gridEnd)];
    for (const x of all) {
      if (!sel.has(x.item.cat)) continue;
      (m.get(x.date) ?? m.set(x.date, []).get(x.date)!).push(x.item);
    }
    for (const list of m.values()) list.sort((a, b) => a.time.localeCompare(b.time));
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, sel, ym.y, ym.m]);

  // 第一次載入時,今天沒有事件就自動選到之後最近一個有事件的日子(只做一次,之後尊重使用者自己點的日子)
  const autoPicked = useRef(false);
  useEffect(() => {
    if (autoPicked.current || events === null) return;
    autoPicked.current = true;
    if ((byDay.get(todayStr)?.length ?? 0) > 0) return;
    const next = [...byDay.keys()].filter((d) => d >= todayStr).sort()[0];
    if (next) setDay(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, byDay]);

  const shift = (d: number) => setYm((v) => {
    const t = new Date(Date.UTC(v.y, v.m - 1 + d, 1));
    return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1 };
  });
  const earnIds = COMPANIES.map(([s]) => `earn:${s}`);
  const picked = byDay.get(day) ?? [];

  const box = (id: string, label: string, hint?: string) => (
    <label key={id} className="flex cursor-pointer items-start gap-2 py-0.5 text-sm" title={hint}>
      <input type="checkbox" checked={sel.has(id)} onChange={() => toggle(id)} className="mt-1" />
      <span>
        <span className="block">{label}</span>
        {hint && <span className="block text-xs leading-5 text-ink-mute">{hint}</span>}
      </span>
    </label>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold">數據行事曆</h1>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => shift(-1)} className="rounded-md border border-line bg-surface px-3 py-1 text-sm hover:bg-paper" aria-label="上個月">‹</button>
          <span className="num min-w-28 text-center font-medium">{ym.y} {pad(ym.m)} 月</span>
          <button onClick={() => shift(1)} className="rounded-md border border-line bg-surface px-3 py-1 text-sm hover:bg-paper" aria-label="下個月">›</button>
          <button onClick={() => { setYm({ y: Number(todayStr.slice(0, 4)), m: Number(todayStr.slice(5, 7)) }); setDay(todayStr); }} className="whitespace-nowrap rounded-md border border-line bg-surface px-3 py-1 text-sm hover:bg-paper">今天</button>
          <button onClick={() => setPanel((v) => !v)} className="whitespace-nowrap rounded-md border border-brand bg-surface px-3 py-1 text-sm font-medium text-brand md:hidden">選擇項目</button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
        <aside className={`card space-y-3 p-4 ${panel ? '' : 'hidden'} md:block`}>
          <div>
            <p className="mb-1 flex items-center justify-between text-sm font-bold">美國經濟數據</p>
            {ECON.map((c) => box(c.id, c.label, c.hint))}
          </div>
          <div>
            <p className="mb-1 flex items-center justify-between text-sm font-bold">
              美國大廠財報
              <span className="text-xs font-normal">
                <button onClick={() => setMany(earnIds, true)} className="text-brand">全選</button>
                <span className="mx-1 text-ink-mute">|</span>
                <button onClick={() => setMany(earnIds, false)} className="text-brand">全不選</button>
              </span>
            </p>
            <div className="grid grid-cols-2 gap-x-2">{COMPANIES.map(([s, n]) => box(`earn:${s}`, n))}</div>
          </div>
          <div>
            <p className="mb-1 text-sm font-bold">台股</p>
            {TW.map((c) => box(c.id, c.label, c.hint))}
          </div>
          <p className="text-xs leading-relaxed text-ink-mute">勾選的項目才會出現在月曆上，選擇會記在這台裝置。</p>
        </aside>

        <section className="card p-3">
          {error ? <p className="p-3 text-sm text-warn">行事曆讀取失敗：{error}</p> : null}
          <div className="grid grid-cols-7 border-b border-line text-center text-xs text-ink-soft">
            {WD.map((w) => <div key={w} className="py-1">{w}</div>)}
          </div>
          <div className="grid grid-cols-7">
            {days.map((d) => {
              const list = byDay.get(d) ?? [];
              const inMonth = Number(d.slice(5, 7)) === ym.m;
              const isToday = d === todayStr;
              return (
                <button
                  key={d}
                  onClick={() => setDay(d)}
                  className={`flex min-h-16 flex-col items-stretch justify-start border-b border-r border-line/60 p-0.5 text-left md:min-h-36 md:p-1 align-top hover:bg-paper ${inMonth ? '' : 'bg-paper/60 text-ink-mute'} ${d === day ? 'bg-brand-soft' : ''}`}
                aria-pressed={d === day}
                aria-label={`${d.slice(5, 7)}/${d.slice(8, 10)}${isToday ? ' 今天' : ''}${list.length ? `，${list.length} 項` : ''}`}
                >
                  <span className={`num mb-0.5 inline-block self-start rounded-full px-1.5 text-xs ${isToday ? 'bg-brand text-white' : ''}`}>{Number(d.slice(8, 10))}</span>
                  <span className="flex flex-wrap gap-0.5 md:hidden">{list.slice(0, 6).map((it, i) => (<span key={i} className={`h-2 w-2 rounded-full ${DOT[it.tone]}`} />))}</span>
                  <span className="hidden space-y-0.5 md:block">
                    {list.slice(0, 5).map((it, i) => (
                      <span key={i} className={`block truncate rounded px-1 text-caption leading-5 ${TONE[it.tone]}`}>{it.star ? '★' : ''}{it.chip}</span>
                    ))}
                    {list.length > 5 && <span className="block text-caption text-ink-mute">還有 {list.length - 5} 項</span>}
                  </span>
                </button>
              );
            })}
          </div>
          {!events && !error && <div className="sk-line m-2 w-1/2" role="status" aria-label="載入中" />}
          {/* 圖例:手機的月曆格只有小圓點,顏色代表的類別在這裡說明 */}
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-2 text-caption text-ink-mute md:hidden" aria-label="圖例">
            {([['econ', '美國經濟數據'], ['fomc', 'FOMC 利率決策'], ['earn', '美國大廠財報'], ['tw', '台股月營收']] as const).map(([k, label]) => (
              <li key={k} className="flex items-center gap-1.5">
                <span className={`h-2 w-2 rounded-full ${DOT[k]}`} aria-hidden="true" />
                {label}
              </li>
            ))}
            <li className="flex items-center gap-1.5">
              <span className="inline-block rounded-full bg-brand px-2 text-white">今天</span>
            </li>
          </ul>
        </section>
      </div>

      <section className="card p-4">
        <h2 className="mb-2 text-base font-bold">{day.slice(0, 4)} {day.slice(5, 7)}/{day.slice(8, 10)}（週{WD[new Date(`${day}T00:00:00Z`).getUTCDay()]}）</h2>
        {picked.length === 0 ? (
          <p className="text-sm text-ink-soft">這天沒有勾選項目的事件。</p>
        ) : (
          <ul className="divide-y divide-line/60 rounded-md border border-line/70">
            {picked.map((it, i) => (
              <li key={i} className="space-y-1 px-3 py-2.5 text-body leading-6">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`shrink-0 rounded px-1.5 py-0.5 text-xs ${TONE[it.tone]}`}>{it.tone === 'earn' ? '財報' : it.tone === 'tw' ? '台股' : it.tone === 'fomc' ? '利率' : '數據'}</span>
                  <span className="min-w-0 flex-1">{it.star && <span className="mr-1 text-amber-500">★</span>}{it.title}</span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 text-xs text-ink-mute">
                  <span className="num">{it.time}</span>
                  <a href={googleLink(day, it)} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">加到 Google 行事曆</a>
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs leading-relaxed text-ink-mute">
          ★ 是高重要性。時間為台北時間，美國夏令與冬令時間切換時會差 1 小時。美國經濟數據的日期來自美國勞工統計局（非農、CPI）、經濟分析局（GDP、PCE）與聯準會（FOMC）公布的時程；PPI 的官方時程來源擋掉自動讀取，暫未列入。財報日期來自 Nasdaq 財報日曆（第三方，非官方），公司可能更改日期，請以公司公告為準。「台股」是法規訂的月營收申報截止日，不是各公司實際公布日。詳細清單每一行的「加到 Google 行事曆」可以把那一筆加進你的行事曆。
        </p>
      </section>
    </div>
  );
}
