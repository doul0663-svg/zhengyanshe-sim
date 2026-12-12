'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase/client';
import { fmtYmd } from '@/lib/format';
import { Frame, Legend, MiniChart, SeriesChart, type MiniChartProps, type OHLC, type Series } from './kit';

/**
 * 「真實案例」：直接讀網站資料庫裡的真實資料（證交所、櫃買、期交所、美國勞工統計局、美國財政部等官方來源），
 * 由程式自動找出案例的日期再標在圖上。資料每天更新，案例也會跟著換成最新的。
 */

export type Daily = { dates: string[]; bars: OHLC[]; vol: number[] };

const cache = new Map<string, Promise<unknown>>();
function once<T>(key: string, fn: () => Promise<T>): Promise<T> {
  if (!cache.has(key)) cache.set(key, fn().catch((e) => {
    cache.delete(key);
    throw e;
  }));
  return cache.get(key) as Promise<T>;
}

/** 個股或大盤（code = 'TAIEX'）最近 n 天的日 K */
export function loadDaily(code: string, n = 250): Promise<Daily> {
  return once(`d:${code}:${n}`, async () => {
    const q = code === 'TAIEX'
      ? supabase.from('index_daily').select('date, open, high, low, close').order('date', { ascending: false }).limit(n)
      : supabase.from('daily_bars').select('date, open, high, low, close, volume').eq('code', code).order('date', { ascending: false }).limit(n);
    const { data, error } = await q;
    if (error) throw error;
    const rows = (data ?? []).slice().reverse() as Record<string, unknown>[];
    return {
      dates: rows.map((r) => r.date as string),
      bars: rows.map((r) => ({ o: Number(r.open), h: Number(r.high), l: Number(r.low), c: Number(r.close) })),
      vol: rows.map((r) => Number(r.volume ?? 0)), // 張
    };
  });
}

/** 任意查詢（結果會快取，同一頁重複用不會重抓） */
export function loadRows<T = Record<string, unknown>>(key: string, fn: () => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  return once(key, async () => {
    const { data, error } = await fn();
    if (error) throw new Error(error.message);
    return (data ?? []) as T[];
  });
}

function useLoad<T>(fn: () => Promise<T>, key: string) {
  const [s, setS] = useState<{ data?: T; err?: string }>({});
  useEffect(() => {
    let alive = true;
    fn().then((data) => alive && setS({ data }), (e: unknown) => alive && setS({ err: e instanceof Error ? e.message : String(e) }));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return s;
}

export const ymd = fmtYmd;

function Shell({ hint, link, err, loading, caption, children }: { hint: string; link?: { href: string; label: string }; err?: string; loading: boolean; caption?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <Frame title="真實案例" hint={hint}>
      {err ? (
        <p className="py-6 text-center text-body-sm text-ink-mute">資料暫時讀不到，晚一點再回來看看。</p>
      ) : loading ? (
        <div className="h-48 animate-pulse rounded-lg bg-paper" aria-label="載入中" />
      ) : (
        <>
          {children}
          {caption && <div className="mt-3 rounded-md bg-brand-soft/60 px-3 py-2 text-body-sm leading-7 text-ink">{caption}</div>}
        </>
      )}
      {link && !err && (
        <Link href={link.href} className="mt-2 inline-flex min-h-9 items-center text-body-sm font-medium text-brand hover:underline">
          {link.label} →
        </Link>
      )}
    </Frame>
  );
}

export type CaseOut = { chart: Omit<MiniChartProps, 'bars'> & { bars?: OHLC[] }; caption: React.ReactNode; legend?: { color: string; label: string; dash?: boolean }[] };

/** 真實 K 線案例：build 收到真實資料，回傳要畫的東西與說明文字 */
export function CaseChart({ code, name, n = 120, hint, build }: { code: string; name: string; n?: number; hint?: string; build: (d: Daily) => CaseOut | null }) {
  const s = useLoad(() => loadDaily(code, Math.max(n, 250)), `${code}:${n}`);
  let out: CaseOut | null = null;
  let d: Daily | undefined;
  if (s.data) {
    const all = s.data;
    const k = Math.max(0, all.dates.length - n);
    d = { dates: all.dates.slice(k), bars: all.bars.slice(k), vol: all.vol.slice(k) };
    // 指標要用較長的資料算，算完再切：把完整資料與起點一起交給 build
    out = build(Object.assign({}, all, { start: k }) as Daily & { start: number });
  }
  const last = d?.dates[d.dates.length - 1];
  return (
    <Shell
      hint={hint ?? `${name}・${last ? `到 ${ymd(last)}` : '最近'}的真實走勢`}
      link={code === 'TAIEX' ? { href: '/', label: '看大盤' } : { href: `/stock/${code}`, label: `看${name}的完整圖表` }}
      err={s.err ?? (s.data && !out ? 'empty' : undefined)}
      loading={!s.data && !s.err}
      caption={out?.caption}
    >
      {out && d && <MiniChart bars={out.chart.bars ?? d.bars} {...out.chart} />}
      {out?.legend && <Legend items={out.legend} />}
    </Shell>
  );
}

/** 把用完整資料算好的指標陣列切成畫面上那一段 */
export const cut = <T,>(a: T[], d: Daily) => a.slice((d as Daily & { start?: number }).start ?? 0);
export const startOf = (d: Daily) => (d as Daily & { start?: number }).start ?? 0;

export type SeriesOut = { labels: string[]; series: Series[]; kind?: 'line' | 'bar'; refs?: { v: number; label?: string; color?: string }[]; marks?: { i: number; text: string; color?: string }[]; unit?: string; signColor?: boolean; digits?: number; caption: React.ReactNode };

/** 真實數列案例（月營收、EPS、本益比、總經數據、殖利率……） */
export function CaseSeries<T>({ k, load, build, hint, link }: { k: string; load: () => Promise<T>; build: (rows: T) => SeriesOut | null; hint: string; link?: { href: string; label: string } }) {
  const s = useLoad(load, k);
  const out = s.data ? build(s.data) : null;
  return (
    <Shell hint={hint} link={link} err={s.err ?? (s.data && !out ? 'empty' : undefined)} loading={!s.data && !s.err} caption={out?.caption}>
      {out && <SeriesChart labels={out.labels} series={out.series} kind={out.kind} refs={out.refs} marks={out.marks} unit={out.unit} signColor={out.signColor} digits={out.digits} />}
    </Shell>
  );
}

/** 真實資料、自訂畫面（例如表格、篩選器） */
export function CaseCustom<T>({ k, load, hint, link, render }: { k: string; load: () => Promise<T>; hint: string; link?: { href: string; label: string }; render: (rows: T) => React.ReactNode }) {
  const s = useLoad(load, k);
  return (
    <Shell hint={hint} link={link} err={s.err} loading={!s.data && !s.err}>
      {s.data !== undefined && render(s.data)}
    </Shell>
  );
}

/** 數字格式 */
export const f1 = (v: number) => v.toLocaleString('zh-TW', { maximumFractionDigits: 1 });
export const f2 = (v: number) => v.toLocaleString('zh-TW', { maximumFractionDigits: 2 });
export const f0 = (v: number) => Math.round(v).toLocaleString('zh-TW');
export const pct = (v: number, d = 1) => `${v >= 0 ? '+' : ''}${v.toFixed(d)}%`;
