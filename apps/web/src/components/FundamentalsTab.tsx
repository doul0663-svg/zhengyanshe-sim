'use client';

import dynamic from 'next/dynamic';
import { TARGET_PRICE_DISCLAIMER } from '@zys/shared';
import { fmtInt, fmtPct, fmtPrice, fmtYmd, trendColor } from '@/lib/format';
import type { FundamentalData } from '@/lib/useFundamentalData';
import { SignalCards } from './SignalCards';

const loading = () => <div className="card h-72 skeleton" />;
const RiverChart = dynamic(() => import('./FundamentalCharts').then((m) => m.RiverChart), { ssr: false, loading });
const RevenueChart = dynamic(() => import('./FundamentalCharts').then((m) => m.RevenueChart), { ssr: false, loading });

/** 基本面分頁:估值、模型目標價與河流圖、月營收、EPS、基本面訊號。 */
export function FundamentalsTab({ data, industry }: { data: FundamentalData; industry: string | null }) {
  return (
    <div className="space-y-5">
      {industry === '金融保險' && (
        <p className="rounded-md bg-warn-soft px-3 py-2 text-sm leading-relaxed text-warn">
          金融保險業的「營收」包含投資損益、保費收入等，單月波動很大，年增率和年減率的參考性比一般產業低；金融股也通常用股價淨值比而不是本益比來評價。
        </p>
      )}
      <ValuationCards data={data} industry={industry} />
      <TargetPriceBlock data={data} />
      {data.series.length > 0 && <RiverChart data={data} />}
      <RevenueSection data={data} />
      <EpsSection data={data} />
      <SignalCards title="基本面訊號" signals={data.signals} date={data.latest?.date ?? null} />
      <p className="text-xs text-ink-mute">
        資料來源為證交所與公開資訊觀測站的公開資料。目前僅涵蓋上市股票；ETF 沒有營收與 EPS。基本面訊號只描述財務數字的狀態，不是買賣建議。
      </p>
    </div>
  );
}

function Cell({ k, v, cls = '', sub }: { k: string; v: string; cls?: string; sub?: string }) {
  return (
    <div>
      <p className="label">{k}</p>
      <p className={`num mt-0.5 ${cls}`}>{v}</p>
      {sub && <p className="mt-0.5 text-xs text-ink-mute">{sub}</p>}
    </div>
  );
}

function ValuationCards({ data, industry }: { data: FundamentalData; industry: string | null }) {
  const l = data.latest;
  const eps = data.epsTtmSeries[data.epsTtmSeries.length - 1]?.value ?? null;
  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-h2">估值</h2>
        <p className="text-xs text-ink-mute">{l ? `${fmtYmd(l.date)} 收盤` : '尚無資料'}{industry ? ` · ${industry}` : ''}</p>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-4">
        <Cell k="本益比（倍）" v={l?.pe == null ? '— 虧損或無資料' : l.pe.toFixed(2)} />
        <Cell k="股價淨值比（倍）" v={l?.pb == null ? '—' : l.pb.toFixed(2)} />
        <Cell k="殖利率" v={l?.dividendYield == null ? '—' : `${l.dividendYield.toFixed(2)}%`} />
        <Cell k="近四季 EPS（元）" v={eps === null ? '—' : fmtPrice(eps)} sub="由收盤價 ÷ 本益比反推" />
      </div>
    </section>
  );
}

function TargetPriceBlock({ data }: { data: FundamentalData }) {
  const t = data.target;
  const price = data.latest?.close ?? null;
  const diff = (target: number | null) => (target !== null && price ? ((target - price) / price) * 100 : null);

  return (
    <section className="card overflow-hidden">
      <div className="border-b border-line bg-paper px-5 py-3">
        <h2 className="text-h2">模型目標價（本益比河流圖法）</h2>
      </div>
      <div className="space-y-4 p-5">
        {t.status === 'loss_making' && <p className="text-sm text-ink-soft">這檔近四季合計虧損，<b>虧損公司不適用本益比法</b>，因此不計算模型目標價。</p>}
        {t.status === 'insufficient_data' && (
          <p className="text-sm text-ink-soft">
            <b>資料不足</b>：過去一年中有效的本益比只有 {t.points} 筆，需要至少 240 筆才能計算百分位，因此不硬算模型目標價。常見原因是新上市，或近一年有一段時間虧損（虧損時本益比沒有值）。
          </p>
        )}
        {t.status === 'ok' && (
          <>
            {/* 手機:三張橫向的列(名稱在左、價格在右),避免三格並排時數字互相疊住;≥sm:三欄置中 */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:text-center">
              {(
                [
                  ['保守', t.low, `P20 · ${t.p20!.toFixed(1)} 倍`],
                  ['中性', t.mid, `P50 · ${t.p50!.toFixed(1)} 倍`],
                  ['樂觀', t.high, `P80 · ${t.p80!.toFixed(1)} 倍`],
                ] as const
              ).map(([name, v, sub]) => (
                <div key={name} className="flex items-center justify-between gap-3 rounded-md border border-line p-3 sm:block">
                  <div className="text-left sm:text-center">
                    <p className="label">{name}</p>
                    <p className="text-xs text-ink-mute sm:hidden">{sub}</p>
                  </div>
                  <div className="text-right sm:text-center">
                    <p className="num whitespace-nowrap text-xl font-medium sm:mt-1">{fmtPrice(v)}</p>
                    <p className={`num text-xs ${trendColor(diff(v))}`}>{diff(v) === null ? '' : `距收盤 ${fmtPct(diff(v))}`}</p>
                    <p className="mt-1 hidden text-xs text-ink-mute sm:block">{sub}</p>
                  </div>
                </div>
              ))}
            </div>
            <p className="text-sm leading-relaxed text-ink-soft">
              算法：近四季 EPS <b className="num">{fmtPrice(t.epsTtm)}</b> 元，乘上這檔股票<b>過去一年自己的本益比</b>的 20%、50%、80% 百分位。目前本益比 <b className="num">{t.currentPe?.toFixed(2)}</b> 倍，
              落在自己過去一年的第 <b className="num">{Math.round((t.peRank ?? 0) * 100)}</b> 百分位（越低代表比歷史便宜）。
            </p>
          </>
        )}
        <p className="rounded-md bg-warn-soft px-3 py-2 text-sm font-medium leading-relaxed text-warn">{TARGET_PRICE_DISCLAIMER}</p>
        <p className="text-xs leading-relaxed text-ink-mute">
          限制：只和自己過去一年的本益比比較，沒有考慮產業與景氣循環的位置；獲利大幅轉變（轉盈、轉虧、一次性損益）時，近四季 EPS 會失真；一年的歷史很短，百分位會隨期間漂移。
          這個數字說明「如果本益比回到自己過去的某個水準，價格會是多少」，不是預測。
        </p>
      </div>
    </section>
  );
}

function RevenueSection({ data }: { data: FundamentalData }) {
  const rows = data.revenue.slice(-12);
  if (rows.length === 0)
    return (
      <section className="card p-5 text-sm text-ink-soft">
        <h2 className="mb-2 text-h2">月營收</h2>
        這檔沒有月營收資料（ETF 與金融業不公布一般產業的月營收）。
      </section>
    );
  const oku = (v: number) => (v / 100_000).toLocaleString('zh-TW', { maximumFractionDigits: 1 });
  return (
    <section className="space-y-3">
      <h2 className="text-h2">月營收</h2>
      {/* 平板橫放與電腦：左圖右表，少捲動、對照方便 */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-5 lg:items-start">
      <div className="min-w-0 lg:sticky lg:top-20 lg:col-span-3"><RevenueChart data={data} /></div>
      <div className="card p-4 sm:p-5 lg:col-span-2">
        <table className="w-full max-w-2xl text-sm">
          <thead>
            <tr className="border-b border-line text-xs text-ink-mute">
              <th className="py-2 text-left font-normal">月份</th>
              <th className="pl-3 text-right font-normal">營收（億）</th>
              <th className="pl-3 text-right font-normal">年增率</th>
              <th className="pl-3 text-right font-normal">月增率</th>
            </tr>
          </thead>
          <tbody>
            {[...rows].reverse().map((r) => (
              <tr key={r.yearMonth} className="border-b border-line/60 hover:bg-sunken/60">
                <td className="num whitespace-nowrap py-2">{r.yearMonth.replace(/^(\d{4})-(\d{2})$/, (_, y, m) => `${y} ${Number(m)}月`)}</td>
                <td className="num pl-3 text-right">{oku(r.revenue)}</td>
                <td className={`num pl-3 text-right ${trendColor(r.yoy)}`}>{r.yoy === null ? '—' : fmtPct(r.yoy)}</td>
                <td className={`num pl-3 text-right ${trendColor(r.mom)}`}>{r.mom === null ? '—' : fmtPct(r.mom)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      </div>
    </section>
  );
}

function EpsSection({ data }: { data: FundamentalData }) {
  if (data.eps.length === 0) return null;
  return (
    <section className="card p-5">
      <h2 className="text-h2">最新財報 EPS</h2>
      <div className="mt-3">
        <table className="w-full max-w-2xl text-sm">
          <thead>
            <tr className="border-b border-line text-xs text-ink-mute">
              <th className="py-2 text-left font-normal">財報</th>
              <th className="pl-3 text-right font-normal">累計 EPS</th>
              <th className="pl-3 text-right font-normal">單季 EPS</th>
            </tr>
          </thead>
          <tbody>
            {data.eps.map((e) => (
              <tr key={e.yearQuarter} className="border-b border-line/60 hover:bg-sunken/60">
                <td className="num py-2">{e.yearQuarter}</td>
                <td className="num pl-3 text-right">{e.epsYtd === null ? '—' : fmtPrice(e.epsYtd)}</td>
                <td className="num pl-3 text-right">{e.eps === null ? '—' : fmtPrice(e.eps)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-ink-mute">累計 EPS 是年初到該季的合計（證交所損益表的給法）；單季 EPS ＝ 本季累計 − 上一季累計，缺上一季資料時算不出來，顯示「—」。</p>
    </section>
  );
}

export { fmtInt };
