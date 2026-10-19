'use client';

import { useMemo, useState } from 'react';
import { aggregateIndustries, changePct, industryNet, netValue, squarify, type FlowMode, type HeatStock, type IndustryAgg, type Rect } from '@zys/shared';
import { useHeatmap } from '@/lib/useHeatmap';
import { fmtUpdated } from '@/lib/useFreshness';
import { ChartFrame } from './ChartFrame';

type Mode = 'change' | FlowMode;

const MODES: { key: Mode; label: string }[] = [
  { key: 'change', label: '漲跌幅' },
  { key: 'all', label: '三大法人' },
  { key: 'foreign', label: '外資' },
  { key: 'trust', label: '投信' },
  { key: 'dealer', label: '自營商' },
];

const W = 1000;
const H = 640;
const NEUTRAL = [226, 230, 236];
const UP = [214, 58, 58]; // 台股慣例:紅=漲/買超
const DOWN = [22, 138, 92]; // 綠=跌/賣超
const CHANGE_SAT = 5; // 漲跌幅 ±5% 顏色最深
const FLOW_SAT = 0.1; // 買賣超金額占成交金額 ±10% 顏色最深

const mix = (t: number, c: number[]) => `rgb(${NEUTRAL.map((n, i) => Math.round(n + (c[i]! - n) * t)).join(',')})`;
/** v 為已除以飽和值的比例(-1 ~ 1),正紅負綠 */
const colorOf = (v: number | null) => (v === null ? '#f1f3f6' : mix(Math.min(Math.abs(v), 1), v >= 0 ? UP : DOWN));

const yi = (v: number) => {
  const digits = Math.abs(v) >= 1e10 ? 0 : 1;
  const text = (Math.abs(v) / 1e8).toLocaleString('zh-TW', { maximumFractionDigits: digits });
  return text === '0' ? '0 億' : `${v >= 0 ? '+' : '−'}${text} 億`; // 四捨五入後是 0 就不顯示正負號
};
const pct = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}%`;

function stockColor(s: HeatStock, mode: Mode): string {
  if (mode === 'change') return colorOf(changePct(s) / CHANGE_SAT);
  const n = netValue(s, mode);
  return colorOf(n === null ? null : n / s.value / FLOW_SAT);
}
function industryColor(a: IndustryAgg, mode: Mode): string {
  if (mode === 'change') return colorOf(a.changePct / CHANGE_SAT);
  const n = industryNet(a, mode);
  return colorOf(n === null ? null : n / a.value / FLOW_SAT / 0.5);
}

const PAD = 3;
const HEAD = 18;

interface Tile {
  key: string;
  rect: Rect;
  title: string;
  fill: string;
  label?: string;
  sub?: string;
}

function layout(industries: IndustryAgg[], mode: Mode) {
  const groups: { key: string; rect: Rect; label: string; sub: string; fill: string }[] = [];
  const tiles: Tile[] = [];
  for (const g of squarify(industries.map((a) => ({ item: a, value: a.value })), { x: 0, y: 0, w: W, h: H })) {
    const a = g.item;
    const net = mode === 'change' ? null : industryNet(a, mode);
    const sub = mode === 'change' ? pct(a.changePct) : net === null ? '法人資料未公布' : yi(net);
    groups.push({ key: a.industry, rect: g.rect, label: a.name, sub, fill: industryColor(a, mode) });
    const showHead = g.rect.h > HEAD + 16 && g.rect.w > 50;
    const inner: Rect = { x: g.rect.x + PAD, y: g.rect.y + PAD + (showHead ? HEAD : 0), w: g.rect.w - PAD * 2, h: g.rect.h - PAD * 2 - (showHead ? HEAD : 0) };
    if (inner.w <= 2 || inner.h <= 2) continue;
    for (const t of squarify(a.stocks.map((s) => ({ item: s, value: s.value })), inner)) {
      const s = t.item;
      const n = mode === 'change' ? null : netValue(s, mode);
      tiles.push({
        key: s.code,
        rect: t.rect,
        fill: stockColor(s, mode),
        title: `${s.code} ${s.name}\n收盤 ${s.close}(${pct(changePct(s))})\n成交金額 ${(s.value / 1e8).toFixed(1)} 億${mode === 'change' ? '' : `\n${MODES.find((m) => m.key === mode)!.label}買賣超(估計) ${n === null ? '尚未公布' : yi(n)}`}`,
        label: s.name,
        sub: mode === 'change' ? pct(changePct(s)) : n === null ? '—' : yi(n),
      });
    }
  }
  return { groups, tiles };
}

/** 全市場熱力圖:方塊大小 = 成交金額;顏色 = 漲跌幅,或法人買賣超占成交金額的比例(紅=買超/上漲、綠=賣超/下跌)。 */
export function MarketHeatmap() {
  const { data, error } = useHeatmap();
  const [mode, setMode] = useState<Mode>('change');

  const industries = useMemo(() => (data ? aggregateIndustries(data.stocks) : []), [data]);
  const { groups, tiles } = useMemo(() => layout(industries, mode), [industries, mode]);
  const hasInst = !!data && data.stocks.some((s) => s.foreign !== null);

  // 資金流向摘要:產業買超/賣超前 3 名(法人資料齊全時)
  const ranking = useMemo(() => {
    if (mode === 'change') return null;
    const list = industries.map((a) => ({ name: a.name, net: industryNet(a, mode) })).filter((x): x is { name: string; net: number } => x.net !== null);
    if (!list.length) return null;
    const sorted = [...list].sort((a, b) => b.net - a.net);
    return { buy: sorted.slice(0, 3), sell: sorted.slice(-3).reverse() };
  }, [industries, mode]);

  const totalValue = industries.reduce((a, i) => a + i.value, 0);

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">資金流向熱力圖{data ? <span className="ml-2 text-sm font-normal text-ink-faint">資料日 {data.date} · 更新於 {fmtUpdated(data.computedAt)}</span> : null}</h2>
        <div className="flex gap-1" role="tablist" aria-label="熱力圖顯示方式">
          {MODES.map((m) => (
            <button
              key={m.key}
              role="tab"
              aria-selected={mode === m.key}
              onClick={() => setMode(m.key)}
              className={`rounded-md border px-2.5 py-1 text-sm ${mode === m.key ? 'border-brand bg-brand text-white' : 'border-line bg-white text-ink-soft hover:bg-paper'}`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="text-sm text-amber-700">熱力圖載入失敗:{error}</p>}
      {!data && !error && <p className="text-sm text-ink-faint">載入中…</p>}
      {data === null && <p className="text-sm text-ink-faint">尚無熱力圖資料(每個交易日 14:40 後更新)。</p>}

      {data && (
        <>
          <ChartFrame title="資金流向熱力圖">
            {(full) => (
              <div className="card overflow-hidden p-2">
                <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ maxHeight: full ? '80vh' : undefined }} role="img" aria-label="全市場熱力圖">
                  {groups.map((g) => (
                    <g key={g.key}>
                      <rect x={g.rect.x} y={g.rect.y} width={g.rect.w} height={g.rect.h} fill="#ffffff" stroke="#9aa5b5" strokeWidth={1} />
                    </g>
                  ))}
                  {tiles.map((t) => (
                    <g key={t.key}>
                      <title>{t.title}</title>
                      <rect x={t.rect.x} y={t.rect.y} width={t.rect.w} height={t.rect.h} fill={t.fill} stroke="#ffffff" strokeWidth={1} />
                      {t.rect.w > 38 && t.rect.h > 22 && (
                        <text x={t.rect.x + t.rect.w / 2} y={t.rect.y + t.rect.h / 2 - (t.rect.h > 34 ? 3 : -4)} textAnchor="middle" fontSize={Math.max(8, Math.min(14, t.rect.w / 5.5))} fill="#1f2937" style={{ pointerEvents: 'none' }}>
                          {t.label}
                        </text>
                      )}
                      {t.rect.w > 46 && t.rect.h > 34 && (
                        <text x={t.rect.x + t.rect.w / 2} y={t.rect.y + t.rect.h / 2 + 11} textAnchor="middle" fontSize={Math.max(8, Math.min(12, t.rect.w / 7))} fill="#374151" style={{ pointerEvents: 'none' }}>
                          {t.sub}
                        </text>
                      )}
                    </g>
                  ))}
                  {groups.map((g) =>
                    g.rect.h > HEAD + 16 && g.rect.w > 50 ? (
                      <g key={`h-${g.key}`} style={{ pointerEvents: 'none' }}>
                        <rect x={g.rect.x + 1} y={g.rect.y + 1} width={g.rect.w - 2} height={HEAD - 1} fill={g.fill} />
                        <text x={g.rect.x + 5} y={g.rect.y + 13} fontSize={11} fontWeight={700} fill="#111827">
                          {g.label} {g.sub}
                        </text>
                      </g>
                    ) : null,
                  )}
                </svg>
              </div>
            )}
          </ChartFrame>

          <div className="flex flex-wrap items-center gap-3 text-xs text-ink-faint">
            <span className="flex items-center gap-1">
              {mode === 'change' ? '下跌' : '賣超'}
              <span className="inline-block h-2.5 w-28 rounded-sm" style={{ background: `linear-gradient(to right, ${colorOf(-1)}, ${colorOf(0)}, ${colorOf(1)})` }} />
              {mode === 'change' ? '上漲' : '買超'}
            </span>
            <span>{mode === 'change' ? `顏色最深 = 漲跌 ±${CHANGE_SAT}%` : `顏色最深 = 買賣超占成交金額 ±${FLOW_SAT * 100}%(產業標題色以 ±${FLOW_SAT * 50}% 為最深)`}</span>
            <span>方塊大小 = 成交金額(全市場 {(totalValue / 1e8).toLocaleString('zh-TW', { maximumFractionDigits: 0 })} 億,{data.stocks.length} 檔)</span>
          </div>

          {mode !== 'change' && !hasInst && <p className="text-sm text-amber-700">這一天的三大法人買賣超還沒公布(約 16:00 後),請先看「漲跌幅」,稍後再回來。</p>}

          {ranking && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="card p-3 text-sm">
                <p className="label mb-1">{MODES.find((m) => m.key === mode)!.label}買超金額前 3 名產業</p>
                {ranking.buy.map((r) => (
                  <p key={r.name} className="flex justify-between">
                    <span>{r.name}</span>
                    <span className="num text-up">{yi(r.net)}</span>
                  </p>
                ))}
              </div>
              <div className="card p-3 text-sm">
                <p className="label mb-1">{MODES.find((m) => m.key === mode)!.label}賣超金額前 3 名產業</p>
                {ranking.sell.map((r) => (
                  <p key={r.name} className="flex justify-between">
                    <span>{r.name}</span>
                    <span className="num text-down">{yi(r.net)}</span>
                  </p>
                ))}
              </div>
            </div>
          )}

          <details className="text-xs text-ink-faint">
            <summary className="cursor-pointer select-none">說明與來源</summary>
            <p className="mt-1">
            資料來源:證交所(個股日成交資訊、上市公司產業別、三大法人買賣超),只含上市股票。買賣超金額 = 買賣超張數 × 1,000 × 當日收盤價,是估計值,不是法人實際成交金額。熱力圖呈現的是已經發生的成交與買賣超,不預測後續走勢,也不構成買賣建議。把滑鼠移到方塊上(手機請長按)可以看個股細節。
            </p>
          </details>
        </>
      )}
    </section>
  );
}
