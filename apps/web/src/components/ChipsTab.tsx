'use client';

import dynamic from 'next/dynamic';
import type { ChipSummary, EntitySummary } from '@zys/shared';
import { expectedTwDate } from '@/lib/expectedDate';
import { fmtUpdated, latestOf, useFreshness } from '@/lib/useFreshness';
import { chipSummary, isWeekend, taipeiParts } from '@zys/shared';
import { fmtInt, fmtSigned, trendColor } from '@/lib/format';
import type { ChipData } from '@/lib/useChipData';
import { SignalCards } from './SignalCards';

const ChipCharts = dynamic(() => import('./ChipCharts').then((m) => m.ChipCharts), {
  ssr: false,
  loading: () => <div className="card h-80 animate-pulse bg-paper" />,
});

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

/** 資料日比現在應有的最新交易日舊時,顯示「尚未公布,目前是 M/D 的資料」,不拿舊值冒充今天 */
function StaleBadge({ date, publishHour }: { date: string; publishHour: number }) {
  if (date >= expectedTwDate(publishHour)) return null;
  return <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 font-medium text-amber-800">尚未公布:目前是 {md(date)} 的資料</span>;
}

const streakText = (n: number) => (n === 0 ? '—' : n > 0 ? `連買 ${n} 日` : `連賣 ${-n} 日`);

/** 籌碼面分頁:法人買賣超摘要、融資融券摘要、走勢圖、籌碼訊號卡片。 */
export function ChipsTab({ data }: { data: ChipData }) {
  const s = data.summary!;
  // 融資融券比三大法人晚公布:法人今天已經有、融資融券還沒有時,融資融券要顯示「有資料的最新一天」,不能拿今天的空欄位充數
  const ms = chipSummary(data.rows.filter((r) => r.margin !== null || r.short !== null)) ?? s;
  return (
    <div className="space-y-5">
      <UpdateInfo kind="institutional" date={s.date} />
      <InstitutionTable s={s} />
      <UpdateInfo kind="margin" date={ms.date} />
      <MarginCards s={ms} />
      <ChipCharts rows={data.rows} />
      <SignalCards title="籌碼面訊號" signals={data.signals} date={s.date} />
      <p className="text-xs text-ink-faint">
        資料日依公布時間而不同:法人買賣超約 17:00 後、融資融券約 21:00 後才有當天資料,公布前顯示的是前一個交易日。資料來源為證交所公開資料(三大法人買賣超、融資融券餘額),單位為張。買超、賣超只反映資金流向,不等於看多或看空。目前僅涵蓋上市股票。
      </p>
    </div>
  );
}

function InstitutionTable({ s }: { s: ChipSummary }) {
  const rows: [string, EntitySummary][] = [
    ['外資', s.foreign],
    ['投信', s.trust],
    ['自營商', s.dealer],
  ];
  const cell = (v: number | null) => <td className={`num py-2 text-right ${trendColor(v)}`}>{v === null ? '—' : fmtSigned(v, 0)}</td>;
  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">三大法人買賣超</h2>
        <p className="text-xs text-ink-faint">
          {s.date} · 單位:張 · 紅為買超、綠為賣超
          <StaleBadge date={s.date} publishHour={18} />
        </p>
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[480px] text-sm">
          <thead>
            <tr className="border-b border-line text-xs text-ink-faint">
              <th className="py-2 text-left font-normal" />
              <th className="text-right font-normal">最新({md(s.date)})</th>
              <th className="text-right font-normal">近 5 日累計</th>
              <th className="text-right font-normal">近 20 日累計</th>
              <th className="text-right font-normal">連續</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([name, e]) => (
              <tr key={name} className="border-b border-line/60">
                <td className="py-2 font-medium">{name}</td>
                {cell(e.today)}
                {cell(e.sum5)}
                {cell(e.sum20)}
                <td className={`text-right text-xs ${trendColor(e.streak)}`}>{streakText(e.streak)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function MarginCards({ s }: { s: ChipSummary }) {
  const item = (k: string, v: string, cls = '') => (
    <div>
      <p className="label">{k}</p>
      <p className={`num mt-0.5 ${cls}`}>{v}</p>
    </div>
  );
  return (
    <section className="card p-5">
      <h2 className="text-lg font-bold">
        融資融券
        <span className="text-xs font-normal text-ink-faint">
          {' '}
          {s.date}
          <StaleBadge date={s.date} publishHour={21} />
        </span>
      </h2>
      <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
        {item('融資餘額(張)', s.margin.balance === null ? '—' : fmtInt(s.margin.balance))}
        {item('融資今日增減', s.margin.change1 === null ? '—' : fmtSigned(s.margin.change1, 0), trendColor(s.margin.change1))}
        {item('融資近 5 日增減', s.margin.change5Pct === null ? '—' : `${fmtSigned(s.margin.change5Pct, 1)}%`, trendColor(s.margin.change5Pct))}
        {item('融券餘額(張)', s.short.balance === null ? '—' : fmtInt(s.short.balance))}
        {item('融券今日增減', s.short.change1 === null ? '—' : fmtSigned(s.short.change1, 0), trendColor(s.short.change1))}
        {item('券資比', s.shortRatio === null ? '—' : `${s.shortRatio.toFixed(1)}%`)}
      </div>
    </section>
  );
}

const WD = ['日', '一', '二', '三', '四', '五', '六'];
const shiftDate = (d: string, n: number) => new Date(new Date(`${d}T00:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);
const weekendDate = (d: string) => [0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay());
const nextWeekday = (d: string) => {
  let x = shiftDate(d, 1);
  while (weekendDate(x)) x = shiftDate(x, 1);
  return x;
};
const dayLabel = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}(${WD[new Date(`${d}T00:00:00Z`).getUTCDay()]})`;

const KINDS = {
  institutional: { name: '三大法人買賣超', job: 'chips_institutional', slot: 16 * 60 + 40, slotText: '16:40', pub: '官方約 16:00–17:00 公布' },
  margin: { name: '融資融券', job: 'chips_margin', slot: 21 * 60 + 40, slotText: '21:40', pub: '官方約 21:30 公布' },
} as const;

/** 資料更新資訊:資料日、系統最後一次更新、下次預計更新(休市日順延;公布前系統每小時會再檢查) */
function UpdateInfo({ kind, date }: { kind: keyof typeof KINDS; date: string }) {
  const fresh = useFreshness();
  const cfg = KINDS[kind];
  const updated = fmtUpdated(latestOf(fresh.data, cfg.job));
  const p = taipeiParts();
  let next: string;
  if (date >= p.date) next = `${dayLabel(nextWeekday(p.date))} 約 ${cfg.slotText}`;
  else if (!isWeekend(p) && p.minutesOfDay < cfg.slot) next = `今天(${dayLabel(p.date)}) 約 ${cfg.slotText}`;
  else if (!isWeekend(p)) next = '今天的資料還沒公布,系統每小時會再檢查,公布後自動更新';
  else next = `${dayLabel(nextWeekday(p.date))} 約 ${cfg.slotText}`;
  return (
    <p className="rounded-md bg-paper px-3 py-2 text-xs leading-relaxed text-ink-soft">
      <b className="text-ink">{cfg.name}</b>
      <span className="mx-2 text-line">|</span>資料日 <span className="num">{date}</span>
      <span className="mx-2 text-line">|</span>系統最後更新 <span className="num">{updated ?? '—'}</span>
      <span className="mx-2 text-line">|</span>下次更新 {next}
      <span className="text-ink-faint">({cfg.pub};遇休市日順延)</span>
    </p>
  );
}
