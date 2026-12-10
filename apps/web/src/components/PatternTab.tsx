'use client';

import dynamic from 'next/dynamic';
import { phonePriceHeight } from '@/lib/chartConfig';
import { useEffect, useMemo, useState } from 'react';
import { detectPatterns, type Signal, type Bar } from '@zys/shared';
import { supabase } from '@/lib/supabase/client';
import type { ChartData } from '@/lib/useChartData';
import { fmtYmd } from '@/lib/format';

const StockCharts = dynamic(() => import('./StockCharts').then((m) => m.StockCharts), {
  ssr: false,
  loading: () => <div className="card h-80 skeleton" />,
});

const DIR: Record<Signal['direction'], { bar: string; chip: string }> = {
  偏多: { bar: 'bg-up', chip: 'bg-danger-soft text-up' },
  偏空: { bar: 'bg-down', chip: 'bg-down-soft text-down' },
  中性: { bar: 'bg-ink-faint', chip: 'bg-paper text-ink-soft' },
};

const LOOKBACK = 60;

interface StatRow {
  pattern_key: string;
  n: number;
  avg_ret: number | null;
  up_rate: number | null;
  horizon: number;
  stocks: number;
}

const pct = (x: number) => `${x > 0 ? '+' : ''}${x.toFixed(2)}%`;

/** 型態分頁:近 60 日 K 線圖上標示型態,下方依日期列出每個型態的說明與限制。 */
export function PatternTab({ data, liveBar }: { data: ChartData; liveBar?: Bar | null }) {
  // useMemo 讓引用保持穩定,圖表才不會因頁面重畫而被重建(會讓縮放、拖曳位置被重設)
  const hits = useMemo(() => detectPatterns(data.bars, LOOKBACK), [data.bars]);
  const [selected, setSelected] = useState<string | null>(null);
  const [stats, setStats] = useState<Map<string, StatRow> | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(new Set());

  // 歷史統計(沒有這張表或讀取失敗時,頁面照常顯示,只是沒有統計那一行)
  useEffect(() => {
    supabase
      .from('pattern_stats')
      .select('pattern_key, n, avg_ret, up_rate, horizon, stocks')
      .then(({ data, error }) => {
        if (!error && data) setStats(new Map((data as StatRow[]).map((r) => [r.pattern_key, { ...r, avg_ret: r.avg_ret === null ? null : Number(r.avg_ret), up_rate: r.up_rate === null ? null : Number(r.up_rate) }])));
      });
  }, []);
  const baseline = stats?.get('_baseline');

  useEffect(() => {
    if (!selected) return;
    document.getElementById(`pat-${selected}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [selected]);

  // 圖上方的型態標籤:每種型態一顆,附出現次數,可開關
  const types = useMemo(() => {
    const m = new Map<string, { key: string; name: string; direction: Signal['direction']; n: number }>();
    for (const h of hits) for (const s of h.signals) m.set(s.key, { key: s.key, name: s.name, direction: s.direction, n: (m.get(s.key)?.n ?? 0) + 1 });
    return [...m.values()].sort((a, b) => b.n - a.n);
  }, [hits]);
  const hiddenKeys = useMemo(() => [...hidden].sort(), [hidden]);
  const visibleHits = useMemo(
    () => hits.map((h) => ({ ...h, signals: h.signals.filter((s) => !hidden.has(s.key)) })).filter((h) => h.signals.length > 0),
    [hits, hidden],
  );
  const toggle = (key: string) =>
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const all = hits.flatMap((h) => h.signals);
  const count = (d: Signal['direction']) => all.filter((s) => s.direction === d).length;
  const lastDate = data.bars[data.bars.length - 1]?.date;
  const latest = hits.find((h) => h.date === lastDate);

  return (
    <div className="space-y-5">
      <div className="card p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold">K 線型態</h2>
          <p className="text-xs text-ink-mute">近 {LOOKBACK} 個交易日 · 點圖上的記號可看說明</p>
        </div>
        <p className="mt-2 text-sm text-ink-soft">
          共出現 <b>{all.length}</b> 次型態：
          <b className="mx-1 text-up">{count('偏多')} 次偏多</b>、<b className="mx-1 text-down">{count('偏空')} 次偏空</b>、{count('中性')} 次中性。
          {latest ? (
            <>
              {' '}最新一天（{lastDate ? fmtYmd(lastDate) : ""}）出現：<b>{latest.signals.map((s) => s.name).join('、')}</b>。
            </>
          ) : (
            ' 最新一天沒有出現任何型態。'
          )}
        </p>
      </div>

      {types.length > 0 && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="型態篩選">
            {types.map((t) => {
              const on = !hidden.has(t.key);
              const dot = t.direction === '偏多' ? 'bg-up' : t.direction === '偏空' ? 'bg-down' : 'bg-ink-faint';
              return (
                <button
                  key={t.key}
                  onClick={() => toggle(t.key)}
                  aria-pressed={on}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${on ? 'border-brand bg-brand-soft text-ink' : 'border-line bg-surface text-ink-mute line-through'}`}
                >
                  <span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden />
                  {t.name}
                  <span className="num text-ink-mute">{t.n}</span>
                </button>
              );
            })}
            {hidden.size > 0 && (
              <button onClick={() => setHidden(new Set())} className="px-2 text-xs text-brand hover:underline">
                全部顯示
              </button>
            )}
          </div>
          <p className="text-xs text-ink-mute">
            <span className="text-up">▲ 紅色向上箭頭</span>=偏多、<span className="text-down">▼ 綠色向下箭頭</span>=偏空、● 灰點=中性。
            長紅、長黑、十字線出現得很頻繁，圖上只畫記號、不寫字：點一下記號會跳到下方對應的卡片，或用上面的標籤把不想看的型態關掉。
          </p>
        </div>
      )}

      <StockCharts data={data} panes={['price']} priceHeight={phonePriceHeight()} patternHits={hits} hiddenKeys={hiddenKeys} onPickDate={setSelected} liveBar={liveBar} />

      {visibleHits.length === 0 ? (
        <div className="card p-5 text-sm text-ink-soft">
          {hits.length === 0 ? `近 ${LOOKBACK} 個交易日沒有出現符合定義的型態。型態的條件很嚴格，沒有出現是常態。` : '目前的篩選沒有留下任何型態，請在上方標籤重新開啟。'}
        </div>
      ) : (
        <ul className="space-y-3">
          {visibleHits.map((h) => (
            <li
              key={h.date}
              id={`pat-${h.date}`}
              className={`card overflow-hidden ${selected === h.date ? 'ring-2 ring-brand' : ''}`}
            >
              <button
                onClick={() => setSelected(h.date)}
                className="num flex w-full items-center justify-between border-b border-line bg-paper px-4 py-1.5 text-left text-xs text-ink-soft"
              >
                <span>{fmtYmd(h.date)}</span>
                <span className="text-ink-mute">收 {data.bars[h.index]?.close.toFixed(2)}</span>
              </button>
              <div className="divide-y divide-line">
                {h.signals.map((s) => (
                  <div key={s.key} className="flex">
                    <div className={`w-1.5 shrink-0 ${DIR[s.direction].bar}`} aria-hidden />
                    <div className="min-w-0 flex-1 space-y-2 p-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-sans text-sm font-bold">{s.name}</h3>
                        <span className={`rounded px-1.5 py-0.5 text-xs ${DIR[s.direction].chip}`}>{s.direction}</span>
                        <span className="ml-auto text-xs text-ink-mute" aria-label={`強度 ${s.strength} / 3`}>
                          強度 {'●'.repeat(s.strength)}
                          <span className="text-line">{'●'.repeat(3 - s.strength)}</span>
                        </span>
                      </div>
                      <p className="text-sm leading-relaxed text-ink-soft">{s.explanation}</p>
                      <p className="border-t border-line pt-2 text-xs leading-relaxed text-ink-mute">
                        <span className="font-medium text-warn">限制：</span>
                        {s.limitation}
                      </p>
                      {s.basis && (
                        <p className="text-xs leading-relaxed text-ink-mute">
                          <span className="font-medium text-brand">判斷依據：</span>
                          {s.basis}
                        </p>
                      )}
                      <StatLine stat={stats?.get(s.key)} baseline={baseline} />
                    </div>
                  </div>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}

      {baseline && (
        <p className="rounded-md bg-warn-soft px-3 py-2 text-xs leading-relaxed text-warn">
          歷史統計怎麼讀：樣本只有約一年、{baseline.stocks} 檔，而且是目前市值最大的股票（本來就偏強，有倖存者偏誤）。
          這段期間任何一天買進、持有 {baseline.horizon} 個交易日，平均就有 {pct(baseline.avg_ret ?? 0)}、{((baseline.up_rate ?? 0) * 100).toFixed(0)}% 的機率上漲，
          所以型態之後的表現要跟這個基準比，不能只看數字是正是負。這些數字描述過去，不能當成預測依據。
        </p>
      )}
      <p className="text-xs text-ink-mute">
        型態只描述 K 線的形狀與傳統解讀，不是買賣建議。同一種型態出現在不同趨勢位置，意義會完全不同；請搭配成交量與其他面向一起判斷。
      </p>
    </div>
  );
}

/** 單一型態的歷史統計:出現次數、之後 N 日平均報酬與上漲比例,並與所有交易日的基準比較。 */
function StatLine({ stat, baseline }: { stat: StatRow | undefined; baseline: StatRow | undefined }) {
  if (!stat || stat.avg_ret === null || stat.up_rate === null) return null;
  const few = stat.n < 30;
  return (
    <p className={`rounded px-2.5 py-1.5 text-xs leading-relaxed ${few ? 'bg-warn-soft text-warn' : 'bg-paper text-ink-soft'}`}>
      <span className="font-medium text-ink">歷史統計（僅供參考）：</span>
      過去約一年、{stat.stocks} 檔共出現 <b>{stat.n}</b> 次；出現後 {stat.horizon} 個交易日平均 <b>{pct(stat.avg_ret)}</b>，上漲比例{' '}
      <b>{(stat.up_rate * 100).toFixed(0)}%</b>
      {baseline?.avg_ret != null && baseline.up_rate != null && (
        <>（所有交易日平均 {pct(baseline.avg_ret)}、上漲 {(baseline.up_rate * 100).toFixed(0)}%）</>
      )}
      。{few && `樣本只有 ${stat.n} 次，參考價值很低。`}
    </p>
  );
}
