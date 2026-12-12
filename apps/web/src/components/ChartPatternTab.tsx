'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import { CHART_PATTERN_TEXTS, CP, chartStatKey, detectChartPatterns, type ChartPattern, type Direction } from '@zys/shared';
import { fmtPrice, fmtYmd } from '@/lib/format';
import { supabase } from '@/lib/supabase/client';
import type { ChartData } from '@/lib/useChartData';

const PatternShapeChart = dynamic(() => import('./PatternShapeChart').then((m) => m.PatternShapeChart), {
  ssr: false,
  loading: () => <div className="card h-96 skeleton" />,
});

interface StatRow {
  pattern_key: string;
  n: number;
  avg_ret: number | null;
  up_rate: number | null;
  horizon: number;
  stocks: number;
}

const DIR: Record<Direction, { bar: string; chip: string }> = {
  偏多: { bar: 'bg-up', chip: 'bg-danger-soft text-up' },
  偏空: { bar: 'bg-down', chip: 'bg-down-soft text-down' },
  中性: { bar: 'bg-ink-faint', chip: 'bg-paper text-ink-soft' },
};

const pct = (x: number) => `${x > 0 ? '+' : ''}${x.toFixed(2)}%`;
const pctInt = (x: number) => `${Math.round(x * 100)}%`;

/** 價格形態分頁:W 底、M 頭、頭肩頂/底、三角收斂的自動辨識結果,畫出頸線與邊線,並附歷史統計。 */
export function ChartPatternTab({ data }: { data: ChartData }) {
  const bars = data.bars;
  const patterns = useMemo(() => detectChartPatterns(bars), [bars]);
  const [selected, setSelected] = useState<number>(0);
  const [stats, setStats] = useState<Map<string, StatRow> | null>(null);

  useEffect(() => {
    supabase
      .from('pattern_stats')
      .select('pattern_key, n, avg_ret, up_rate, horizon, stocks')
      .like('pattern_key', 'cp:%')
      .then(({ data: rows, error }) => {
        if (!error && rows) setStats(new Map((rows as StatRow[]).map((r) => [r.pattern_key, { ...r, avg_ret: r.avg_ret === null ? null : Number(r.avg_ret), up_rate: r.up_rate === null ? null : Number(r.up_rate) }])));
      });
  }, []);

  const current: ChartPattern | null = patterns[selected] ?? null;
  const baseline = stats?.get('cp:_baseline');

  return (
    <div className="space-y-3">
      {/* 說明壓成一行、圖往上移:電腦一個畫面就看得到圖 */}
      <section className="space-y-1">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="text-h3">價格形態</h2>
          <p className="text-sm text-ink-soft">近 {CP.maxAge} 個交易日內的 W 底、M 頭、頭肩頂、頭肩底與三角收斂；點下方的形態卡片可切換圖上顯示的形態。</p>
        </div>
        <details className="text-body-sm text-ink-mute">
          <summary className="cursor-pointer select-none">這些形態可靠嗎？</summary>
          <p className="mt-1 leading-6">這些形態的名稱來自教科書，但<b>教科書沒有公定的數字門檻</b>，辨識的條件是本專案的設定（每張卡片都寫了），不同的人畫出來的形態常常不同。</p>
        </details>
      </section>

      {patterns.length > 0 && <PatternShapeChart bars={bars} pattern={current} />}

      {patterns.length === 0 ? (
        <div className="card p-5 text-sm text-ink-soft">
          近 {CP.maxAge} 個交易日內沒有出現符合條件的價格形態。這些形態的條件很嚴格，沒有出現是常態；完整的條件請看下方「辨識參數」。
        </div>
      ) : (
        <ul className="space-y-3">
          {patterns.map((p, i) => {
            const t = CHART_PATTERN_TEXTS[p.key];
            const on = i === selected;
            const dates = `${p.points[0]!.date} ~ ${p.points[p.points.length - 1]!.date}`;
            return (
              <li key={`${p.key}-${p.startIndex}`} className={`card overflow-hidden ${on ? 'ring-2 ring-brand' : ''}`}>
                <button onClick={() => setSelected(i)} className="flex w-full flex-wrap items-center gap-2 border-b border-line bg-paper px-4 py-2 text-left" aria-pressed={on}>
                  <span className="font-bold">{p.name}</span>
                  <span className={`rounded px-1.5 py-0.5 text-xs ${DIR[p.direction].chip}`}>{p.direction}</span>
                  <span className={`rounded px-1.5 py-0.5 text-xs ${p.status === '已突破' ? 'bg-brand-soft text-brand' : 'bg-warn-soft text-warn'}`}>
                    {p.status === '已突破' ? `${p.direction === '偏空' ? '已跌破' : '已突破'} ${bars[p.breakoutIndex!]!.date}` : '形成中（尚未突破）'}
                  </span>
                  <span className="num ml-auto text-xs text-ink-mute">{dates}</span>
                </button>
                <div className="flex">
                  <div className={`w-1.5 shrink-0 ${DIR[p.direction].bar}`} aria-hidden />
                  <div className="min-w-0 flex-1 space-y-3 p-4">
                    <p className="text-sm leading-relaxed text-ink-soft">{t.explanation}</p>
                    <ul className="flex flex-wrap gap-2 text-xs">
                      {p.points.map((pt) => (
                        <li key={`${pt.label}${pt.index}`} className="rounded border border-line px-2 py-1">
                          <span className="text-ink-mute">{pt.label}</span> <span className="num">{fmtYmd(pt.date)}</span> <span className="num font-medium">{fmtPrice(pt.price)}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="border-t border-line pt-2 text-xs leading-relaxed text-ink-mute">
                      <span className="font-medium text-warn">限制：</span>
                      {t.limitation}
                    </p>
                    <details className="text-xs leading-relaxed text-ink-mute">
                      <summary className="cursor-pointer font-medium text-brand">判斷依據與條件</summary>
                      <p className="mt-1">{t.basis}</p>
                    </details>
                    <StatLines p={p} stats={stats} baseline={baseline} />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {baseline && (
        <p className="rounded-md bg-warn-soft px-3 py-2 text-xs leading-relaxed text-warn">
          歷史統計怎麼讀：以形態「突破（跌破）當天」為事件，看之後 {baseline.horizon} 個交易日。樣本只有約一年、{baseline.stocks} 檔大型股，且多數形態只出現幾次到十幾次，次數很少時數字沒有參考價值。
          這段期間任何一天持有 {baseline.horizon} 個交易日，平均就有 {pct(baseline.avg_ret ?? 0)}、{pctInt(baseline.up_rate ?? 0)} 的機率上漲，所以要跟這個基準比，不能只看正負。這些數字描述過去，不能當成預測依據。
        </p>
      )}

      <details className="card p-5 text-sm">
        <summary className="cursor-pointer font-bold">辨識參數（本專案的設定，沒有公定標準）</summary>
        <dl className="mt-3 grid gap-x-6 gap-y-1.5 text-xs sm:grid-cols-[14rem_1fr]">
          <Param k="轉折點（ZigZag）門檻" v={`價格反向走 ${pctInt(CP.zigzagThreshold)} 才確認一個轉折`} />
          <Param k="雙重底/頂" v={`價差 ≤ ${pctInt(CP.doubleTolerance)}；中間反彈/回檔 ≥ ${pctInt(CP.doubleMinDepth)}；相隔 ${CP.doubleMinSpacing}–${CP.doubleMaxSpacing} 根`} />
          <Param k="頭肩頂/底" v={`頭部超出兩肩 ≥ ${pctInt(CP.headMargin)}；兩肩差 ≤ ${pctInt(CP.shoulderTolerance)}；頸線兩點差 ≤ ${pctInt(CP.neckTolerance)}；跨度 ≥ ${CP.hsMinSpan} 根`} />
          <Param k="三角形" v={`水平邊誤差 ≤ ${pctInt(CP.flatTolerance)}；斜邊變動 ≥ ${pctInt(CP.slopeMinChange)}；跨度 ≥ ${CP.triMinSpan} 根；最後轉折距今 ≤ ${CP.triMaxAge} 根`} />
          <Param k="突破的定義" v="收盤價超出頸線或邊線（用收盤，不用盤中高低點）" />
          <Param k="回報範圍" v={`最後一個關鍵轉折在最近 ${CP.maxAge} 根 K 線以內`} />
        </dl>
        <p className="mt-3 text-xs text-ink-mute">辨識只使用已確認的轉折點，偵測時不會偷看未來；但最後一個轉折要等價格反向走完門檻才確認，所以形態永遠是事後才看得出來。</p>
      </details>

      <p className="text-xs text-ink-mute">價格形態只描述價格的形狀與傳統解讀，不是買賣建議。同樣的形態出現在不同位置、不同成交量下，意義會很不同。</p>
    </div>
  );
}

function Param({ k, v }: { k: string; v: string }) {
  return (
    <>
      <dt className="text-ink-mute">{k}</dt>
      <dd>{v}</dd>
    </>
  );
}

/** 該形態突破(跌破)後的歷史統計。三角形要分「向上突破」與「向下突破」兩種結果。 */
function StatLines({ p, stats, baseline }: { p: ChartPattern; stats: Map<string, StatRow> | null; baseline: StatRow | undefined }) {
  if (!stats) return null;
  const isTriangle = p.key.startsWith('tri_');
  const entries: { label: string; row: StatRow | undefined }[] = isTriangle
    ? p.status === '已突破'
      ? [{ label: p.direction === '偏多' ? '向上突破後' : '向下突破後', row: stats.get(chartStatKey(p.key, p.direction)) }]
      : [
          { label: '向上突破後', row: stats.get(chartStatKey(p.key, '偏多')) },
          { label: '向下突破後', row: stats.get(chartStatKey(p.key, '偏空')) },
        ]
    : [{ label: p.direction === '偏空' ? '跌破頸線後' : '站上頸線後', row: stats.get(chartStatKey(p.key, p.direction)) }];

  return (
    <div className="space-y-1.5">
      {entries.map(({ label, row }) => {
        if (!row || row.avg_ret === null || row.up_rate === null) {
          return (
            <p key={label} className="rounded bg-paper px-2.5 py-1.5 text-xs text-ink-soft">
              <span className="font-medium text-ink">歷史統計（{label}）：</span>過去一年在這批股票中沒有出現過。
            </p>
          );
        }
        const few = row.n < 30;
        return (
          <p key={label} className={`rounded px-2.5 py-1.5 text-xs leading-relaxed ${few ? 'bg-warn-soft text-warn' : 'bg-paper text-ink-soft'}`}>
            <span className="font-medium text-ink">歷史統計（{label}，僅供參考）：</span>
            過去約一年、{row.stocks} 檔共出現 <b>{row.n}</b> 次；之後 {row.horizon} 個交易日平均 <b>{pct(row.avg_ret)}</b>，上漲比例 <b>{pctInt(row.up_rate)}</b>
            {baseline?.avg_ret != null && baseline.up_rate != null && <>（所有交易日平均 {pct(baseline.avg_ret)}、上漲 {pctInt(baseline.up_rate)}）</>}。
            {few && `樣本只有 ${row.n} 次，參考價值很低。`}
          </p>
        );
      })}
    </div>
  );
}
