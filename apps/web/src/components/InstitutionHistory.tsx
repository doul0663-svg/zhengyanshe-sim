'use client';

import { useMemo, useState } from 'react';
import type { ChipRow } from '@zys/shared';
import { fmtSigned, fmtYmd, trendColor } from '@/lib/format';

const WINDOWS = [5, 10, 20, 60] as const;
const WD = ['日', '一', '二', '三', '四', '五', '六'];
/** 卷軸能看到的最遠天數(約兩個月的交易日);更久的請看上方「近 60 日累計」 */
const SCROLL_DAYS = 45;

const sum = (rows: ChipRow[], k: 'foreign' | 'trust' | 'dealer') => rows.reduce((a, r) => a + (r[k] ?? 0), 0);
const total = (r: ChipRow) => (r.foreign ?? 0) + (r.trust ?? 0) + (r.dealer ?? 0);

/**
 * 三大法人:上方選 5 / 10 / 20 / 60 日看累計買賣超與占成交量的比例(法人結構的變化),
 * 下方是一個卷軸清單,由今天往前列出約兩個月每天的買賣超;更久的資料請用「60 日」累計。
 */
export function InstitutionHistory({ rows, volume }: { rows: ChipRow[]; volume: Map<string, number> }) {
  const [win, setWin] = useState<(typeof WINDOWS)[number]>(20);
  const withInst = useMemo(() => rows.filter((r) => r.foreign !== null || r.trust !== null || r.dealer !== null), [rows]);
  const recent = withInst.slice(-win);
  const vol = recent.reduce((a, r) => a + (volume.get(r.date) ?? 0), 0);
  const entities: [string, 'foreign' | 'trust' | 'dealer'][] = [['外資', 'foreign'], ['投信', 'trust'], ['自營商', 'dealer']];
  const list = [...withInst].slice(-SCROLL_DAYS).reverse();
  const share = (n: number) => (vol > 0 ? `${fmtSigned((n / vol) * 100, 1)}%` : '—');

  return (
    <section className="card space-y-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">三大法人買賣超</h2>
        <div className="flex gap-1" role="tablist" aria-label="累計天數">
          {WINDOWS.map((w) => (
            <button key={w} role="tab" aria-selected={win === w} onClick={() => setWin(w)} className={`rounded-md border px-3 py-1.5 text-sm ${win === w ? 'border-brand bg-brand text-white' : 'border-line bg-surface text-ink-soft hover:bg-paper'}`}>
              {w} 日
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="mb-2 text-body-sm leading-5 text-ink-mute">近 {recent.length} 個交易日累計（單位：張，紅為買超、綠為賣超）;占成交量 = 該法人累計買賣超 ÷ 同期成交量，看是誰在主導。</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[...entities.map(([name, k]) => ({ name, n: sum(recent, k) })), { name: '三大法人合計', n: recent.reduce((a, r) => a + total(r), 0) }].map((e) => (
            <div key={e.name} className="rounded-md bg-paper px-4 py-3">
              <p className="label">{e.name}</p>
              <p className={`num mt-1 text-lg font-medium ${trendColor(e.n)}`}><span className="mr-1 align-middle text-[0.6em]">{e.n > 0 ? "▲" : e.n < 0 ? "▼" : ""}</span>{fmtSigned(e.n, 0)}</p>
              <p className={`num text-body-sm ${trendColor(e.n)}`}>占成交量 {share(e.n)}</p>
            </div>
          ))}
        </div>
      </div>

      <div>
        <p className="mb-2 text-body-sm leading-5 text-ink-mute">每日明細：往下捲可看到約兩個月前；更久的請看上方 60 日累計。</p>
        <div className="max-h-[26rem] overflow-auto rounded-md border border-line/70">
          <table className="w-full min-w-[520px] text-body">
            <thead className="sticky top-0 bg-surface shadow-[0_1px_0_0_rgb(var(--line))]">
              <tr className="text-left text-body-sm text-ink-mute">
                <th className="px-3 py-2 font-normal">日期</th>
                <th className="px-3 text-right font-normal">外資</th>
                <th className="px-3 text-right font-normal">投信</th>
                <th className="px-3 text-right font-normal">自營商</th>
                <th className="px-3 text-right font-normal">合計</th>
                <th className="px-3 text-right font-normal">占成交量</th>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => {
                const t = total(r);
                const v = volume.get(r.date) ?? 0;
                const cell = (n: number | null) => <td className={`num px-3 py-2 text-right ${trendColor(n)}`}>{n === null ? '—' : `${n > 0 ? '▲ ' : n < 0 ? '▼ ' : ''}${fmtSigned(n, 0)}`}</td>;
                return (
                  <tr key={r.date} className="border-b border-line/50">
                    <td className="num whitespace-nowrap px-3 py-2">
                      {fmtYmd(r.date)} <span className="text-body-sm text-ink-mute">週{WD[new Date(`${r.date}T00:00:00Z`).getUTCDay()]}</span>
                    </td>
                    {cell(r.foreign)}
                    {cell(r.trust)}
                    {cell(r.dealer)}
                    <td className={`num px-3 py-2 text-right font-medium ${trendColor(t)}`}>{fmtSigned(t, 0)}</td>
                    <td className={`num px-3 py-2 text-right ${trendColor(t)}`}>{v > 0 ? `${fmtSigned((t / v) * 100, 1)}%` : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
