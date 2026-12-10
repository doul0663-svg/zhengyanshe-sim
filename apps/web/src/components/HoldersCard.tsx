'use client';

import { HOLDER_NOTE } from '@zys/shared';
import { fmtInt, fmtSigned, fmtYmd, trendColor } from '@/lib/format';
import { useHolders } from '@/lib/useHolders';
import { SeriesChart, type SeriesSpec } from './SeriesChart';

/** 集保股權分散:千張大戶、400 張大戶、散戶的持股比例與持有人數(每週五公布)。 */
export function HoldersCard({ code }: { code: string }) {
  const { rows, error } = useHolders(code);
  if (error) return <section className="card p-5 text-sm text-warn">大戶散戶資料載入失敗：{error}</section>;
  if (rows === null) return <div className="card h-40 skeleton" />;
  if (rows.length === 0) {
    return (
      <section className="card space-y-2 p-5 sm:p-6">
        <h2 className="text-h2">大戶與散戶持股</h2>
        <p className="text-body leading-7 text-ink-soft">這檔還沒有集保股權分散資料。系統每週同步一次（集保每週五公布），同步後這裡會出現，歷史從第一次同步開始累積。</p>
      </section>
    );
  }
  const last = rows[rows.length - 1]!;
  const prev = rows.length > 1 ? rows[rows.length - 2] : null;
  const d = (a: number | null, b: number | null | undefined) => (a === null || b === null || b === undefined ? null : Math.round((a - b) * 100) / 100);
  const items: { name: string; v: string; ch: number | null; hint: string }[] = [
    { name: '千張大戶', v: `${last.big1000.toFixed(2)}%`, ch: d(last.big1000, prev?.big1000), hint: '持股 1,000 張以上' },
    { name: '400 張以上', v: `${last.big400.toFixed(2)}%`, ch: d(last.big400, prev?.big400), hint: '持股 400 張以上（含千張）' },
    { name: '散戶', v: last.retail === null ? '—' : `${last.retail.toFixed(2)}%`, ch: d(last.retail, prev?.retail), hint: '持股 10 張以下' },
  ];
  const series: SeriesSpec[] =
    rows.length >= 2
      ? [
          { id: 'b1000', kind: 'line', label: '千張大戶 %', color: '#c2410c', data: rows.map((r) => ({ time: r.date, value: r.big1000 })) },
          { id: 'retail', kind: 'line', label: '散戶 %', color: '#2f7fc1', data: rows.map((r) => (r.retail === null ? { time: r.date, value: null } : { time: r.date, value: r.retail })) },
        ]
      : [];
  return (
    <section className="card space-y-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-h2">大戶與散戶持股</h2>
        <p className="text-body-sm text-ink-mute">資料日 {fmtYmd(last.date)}（每週公布）</p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {items.map((it) => (
          <div key={it.name} className="rounded-md bg-paper px-4 py-3">
            <p className="label">{it.name}</p>
            <p className="num mt-1 text-xl font-medium">{it.v}</p>
            <p className={`num text-body-sm ${trendColor(it.ch)}`}>{it.ch === null ? '尚無上週資料可比較' : `較上週 ${fmtSigned(it.ch, 2)} 個百分點`}</p>
            <p className="text-body-sm text-ink-mute">{it.hint}</p>
          </div>
        ))}
      </div>
      <p className="text-body leading-7 text-ink-soft">
        持有人數 <span className="num font-medium text-ink">{fmtInt(last.holders)}</span> 人
        {prev ? `（較上週 ${fmtSigned(last.holders - prev.holders, 0)} 人）` : ''}。大戶比例上升、散戶比例下降，代表持股往大額集中；反之代表分散。這只描述持股結構，不是買賣建議。
      </p>
      {/* 大戶約八成、散戶約一成，畫在同一張圖會都變成平線；分成兩張、各用自己的刻度，才看得出每週的變化 */}
      {series.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SeriesChart bare title="千張大戶持股比例（%，每週）" series={[series[0]!]} height={200} tight />
          <SeriesChart bare title="散戶持股比例（%，每週）" series={[series[1]!]} height={200} tight />
        </div>
      ) : <p className="rounded-md bg-paper px-3 py-2 text-body-sm leading-5 text-ink-soft">目前只有一週的資料，走勢圖要累積到第二週才會出現。</p>}
      <p className="text-body-sm leading-5 text-ink-mute">{HOLDER_NOTE}{rows.some((r) => r.retail === null) ? ' 較早幾週的資料是一次性從「神秘金字塔」網站（第三方整理，原始來源同為集保）補入，只有大戶比例與人數，沒有散戶比例；之後每週由集保官方資料累積。' : ''}</p>
    </section>
  );
}
