'use client';

import { useMemo } from 'react';
import { GOLD_FUT, GRAMS_PER_TAI_CHIEN, goldTwdPerGram } from '@zys/shared';
import { expectedUsDate } from '@/lib/expectedDate';
import { fmtYmd, trendColor } from '@/lib/format';
import { latestOf, useFreshness } from '@/lib/useFreshness';
import { useGold } from '@/lib/useOilTreasury';
import { DataCard } from './DataCard';
import { SeriesChart, type SeriesSpec } from './SeriesChart';

const num = (v: number, d = 2) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const signed = (v: number, d = 2) => `${v >= 0 ? '+' : '−'}${num(Math.abs(v), d)}`;
/** 換算新台幣那條線的顏色(和原油各線一樣用固定色,深淺模式都看得清楚) */
const TWD_LINE = '#b07d12';

/** 往回 n 個月那天(或之前最近一天)的值;資料起點晚於那天 10 天以內時用第一筆(一年期常差幾天) */
function valueMonthsAgo(series: { date: string; value: number }[], months: number): number | null {
  const last = series.at(-1);
  if (!last) return null;
  const d = new Date(`${last.date}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - months);
  const target = d.toISOString().slice(0, 10);
  if (series[0]!.date > target) {
    const gapDays = (Date.parse(series[0]!.date) - Date.parse(target)) / 86_400_000;
    return gapDays <= 10 ? series[0]!.value : null; // 差太多就是資料不夠久
  }
  for (let i = series.length - 1; i >= 0; i--) if (series[i]!.date <= target) return series[i]!.value;
  return null;
}

const PERIODS: [string, number][] = [
  ['近 1 個月', 1],
  ['近 3 個月', 3],
  ['近 6 個月', 6],
  ['近 1 年', 12],
];

/** 黃金分頁:國際金價(美元)、換算成新台幣的金價,以及兩者在不同期間的漲跌幅對照(差距來自匯率)。 */
export function GoldMarket() {
  const { data, error } = useGold();
  const fresh = useFreshness();
  const updatedAt = latestOf(fresh.data, 'commodities_daily');

  const view = useMemo(() => {
    if (!data || data.gold.length === 0) return null;
    const bars = data.gold;
    const last = bars.at(-1)!;
    const prev = bars.at(-2);
    const usd = { close: last.close, change: prev ? last.close - prev.close : null, pct: prev ? (last.close / prev.close - 1) * 100 : null };

    // 每個金價日配「當天或之前最近一天」的匯率
    const fx = data.usdtwd;
    let j = 0;
    const twd: { date: string; value: number; rate: number }[] = [];
    for (const b of bars) {
      while (j + 1 < fx.length && fx[j + 1]!.date <= b.date) j++;
      if (fx[j] && fx[j]!.date <= b.date) twd.push({ date: b.date, value: goldTwdPerGram(b.close, fx[j]!.close), rate: fx[j]!.close });
    }
    const tLast = twd.at(-1) ?? null;
    const tPrev = twd.at(-2) ?? null;

    const usdSeries = bars.map((b) => ({ date: b.date, value: b.close }));
    const rows = PERIODS.map(([label, m]) => {
      const u0 = valueMonthsAgo(usdSeries, m);
      const t0 = valueMonthsAgo(twd, m);
      return { label, usd: u0 ? (last.close / u0 - 1) * 100 : null, twd: t0 && tLast ? (tLast.value / t0 - 1) * 100 : null };
    });

    const candle: SeriesSpec = {
      id: 'gold',
      kind: 'candle',
      label: '日 K（紅漲綠跌）',
      data: bars.filter((b) => b.open !== null && b.high !== null && b.low !== null).map((b) => ({ time: b.date, open: b.open!, high: b.high!, low: b.low!, close: b.close })),
    };
    const twdLine: SeriesSpec = { id: 'gold-twd', kind: 'line', label: '新台幣／公克（換算）', color: TWD_LINE, data: twd.map((p) => ({ time: p.date, value: Math.round(p.value) })) };
    return { last, usd, tLast, tChange: tLast && tPrev ? tLast.value - tPrev.value : null, tPct: tLast && tPrev ? (tLast.value / tPrev.value - 1) * 100 : null, rows, candle, twdLine };
  }, [data]);

  if (error) return <p className="text-body-sm text-warn">黃金資料暫時讀不到，請稍後按「更新資料」再試。</p>;
  if (!data) return <div className="sk-card" role="status" aria-label="載入中" />;
  if (!view) return <p className="text-body-sm text-ink-mute">黃金資料還沒有進來，系統每天會自動抓取。</p>;

  const { last, usd, tLast, tChange, tPct, rows, candle, twdLine } = view;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-2">
        <DataCard title={GOLD_FUT.name} dataDate={last.date} updatedAt={updatedAt} expectedDate={expectedUsDate()} source={GOLD_FUT.source} note={GOLD_FUT.note}>
          <div className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className={`num text-num-lg ${trendColor(usd.change)}`}>{num(usd.close)}</span>
            <span className="text-caption text-ink-mute">{GOLD_FUT.unit}</span>
            {usd.change !== null && usd.pct !== null && (
              <span className={`num text-body-sm ${trendColor(usd.change)}`}>
                {signed(usd.change)}（{signed(usd.pct)}%）
              </span>
            )}
          </div>
          <SeriesChart bare title={GOLD_FUT.name} series={[candle]} height={220} />
        </DataCard>

        <DataCard
          title="換算成新台幣"
          dataDate={tLast?.date ?? null}
          updatedAt={updatedAt}
          note={`用當天的國際金價（美元/盎司）乘上美元兌新台幣匯率，再除以 1 盎司約 31.1 公克換算而來；1 台錢 = ${GRAMS_PER_TAI_CHIEN} 公克。這是換算值，不含銀行買賣價差與手續費，和臺灣銀行黃金存摺或銀樓牌價不同。`}
        >
          {tLast ? (
            <>
              <div className="mb-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className={`num text-num-lg ${trendColor(tChange)}`}>{num(tLast.value, 0)}</span>
                <span className="text-caption text-ink-mute">元／公克</span>
                {tChange !== null && tPct !== null && (
                  <span className={`num text-body-sm ${trendColor(tChange)}`}>
                    {signed(tChange, 0)}（{signed(tPct)}%）
                  </span>
                )}
              </div>
              <p className="mb-2 text-body-sm text-ink-soft">
                約 <span className="num text-ink">{num(tLast.value * GRAMS_PER_TAI_CHIEN, 0)}</span> 元／台錢・匯率 <span className="num text-ink">{num(tLast.rate, 3)}</span>
              </p>
              <SeriesChart bare title="換算成新台幣" series={[twdLine]} height={180} />
            </>
          ) : (
            <p className="text-body-sm text-ink-mute">匯率資料還沒有進來，暫時無法換算。</p>
          )}
        </DataCard>
      </div>

      <DataCard
        title="美元與新台幣計價的漲跌幅"
        dataDate={last.date}
        updatedAt={updatedAt}
        note="同一段期間，用美元計價和換算成新台幣計價的金價漲跌幅可能不同，差距來自匯率：新台幣貶值時，新台幣計價的漲幅會比較大；新台幣升值時則比較小。期間以最新資料日往回推算。"
      >
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-4">
          {rows.map((r) => (
            <div key={r.label} className="bg-surface px-3 py-3">
              <dt className="text-body-sm font-medium text-ink-soft">{r.label}</dt>
              <dd className="mt-1.5 flex items-baseline justify-between gap-2 text-body-sm">
                <span className="text-ink-mute">美元</span>
                <span className={`num ${trendColor(r.usd)}`}>{r.usd === null ? '—' : `${signed(r.usd)}%`}</span>
              </dd>
              <dd className="mt-0.5 flex items-baseline justify-between gap-2 text-body-sm">
                <span className="text-ink-mute">新台幣</span>
                <span className={`num ${trendColor(r.twd)}`}>{r.twd === null ? '—' : `${signed(r.twd)}%`}</span>
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-caption text-ink-mute">計算到 {fmtYmd(last.date)}。</p>
      </DataCard>
    </div>
  );
}
