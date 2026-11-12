'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { aggregateIndustries, changePct, industryNet, netValue, squarify, type FlowMode, type HeatStock, type IndustryAgg, type Rect } from '@zys/shared';
import { useHeatmap } from '@/lib/useHeatmap';
import { fmtUpdated } from '@/lib/useFreshness';
import { fmtYmd } from '@/lib/format';
import { ChartFrame } from './ChartFrame';
import { isDark } from '@/lib/theme';

type Mode = 'change' | FlowMode;

const MODES: { key: Mode; label: string }[] = [
  { key: 'change', label: '漲跌幅' },
  { key: 'all', label: '三大法人' },
  { key: 'foreign', label: '外資' },
  { key: 'trust', label: '投信' },
  { key: 'dealer', label: '自營商' },
];

const neutral = () => (isDark() ? [40, 52, 72] : [226, 230, 236]);
const UP = [214, 58, 58]; // 台股慣例:紅=漲/買超
const DOWN = [22, 138, 92]; // 綠=跌/賣超
const CHANGE_SAT = 5; // 漲跌幅 ±5% 顏色最深
const FLOW_SAT = 0.1; // 買賣超金額占成交金額 ±10% 顏色最深

const mix = (t: number, c: number[]) => `rgb(${neutral().map((n, i) => Math.round(n + (c[i]! - n) * t)).join(',')})`;
/** v 為已除以飽和值的比例(-1 ~ 1),正紅負綠 */
const colorOf = (v: number | null) => (v === null ? (isDark() ? '#1b2740' : '#f1f3f6') : mix(Math.min(Math.abs(v), 1), v >= 0 ? UP : DOWN));

const yi = (v: number) => {
  const digits = Math.abs(v) >= 1e10 ? 0 : 1;
  const text = (Math.abs(v) / 1e8).toLocaleString('zh-TW', { maximumFractionDigits: digits });
  return text === '0' ? '0 億' : `${v >= 0 ? '+' : '−'}${text} 億`; // 四捨五入後是 0 就不顯示正負號
};
const pct = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}%`;
/** 方塊與標題上的標示用 ▲▼(紅綠之外的第二線索,色盲也能分辨);提示文字仍用正負號 */
const pctA = (v: number) => `${v >= 0 ? '▲' : '▼'}${Math.abs(v).toFixed(2)}%`;
const yiA = (v: number) => `${v > 0 ? '▲' : v < 0 ? '▼' : ''}${yi(v).replace(/^[+−]/, '')}`;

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
const MAX_ZOOM = 8;
const HEAD = 20; // 產業標題列的高度(縮放倍率 1 時的像素)

interface VB { x: number; y: number; w: number; h: number }

interface Tile {
  key: string;
  rect: Rect;
  title: string;
  fill: string;
  label: string;
  sub: string;
}

function layout(industries: IndustryAgg[], mode: Mode, W: number, H: number) {
  const groups: { key: string; rect: Rect; label: string; sub: string; fill: string }[] = [];
  const tiles: Tile[] = [];
  for (const g of squarify(industries.map((a) => ({ item: a, value: a.value })), { x: 0, y: 0, w: W, h: H })) {
    const a = g.item;
    const net = mode === 'change' ? null : industryNet(a, mode);
    const sub = mode === 'change' ? pctA(a.changePct) : net === null ? '法人資料未公布' : yiA(net);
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
        title: `${s.code} ${s.name}\n收盤 ${s.close}(${pct(changePct(s))})\n成交金額 ${(s.value / 1e8).toFixed(1)} 億${mode === 'change' ? '' : `\n${MODES.find((m) => m.key === mode)!.label}買賣超（估計） ${n === null ? '尚未公布' : yi(n)}`}`,
        label: s.name,
        sub: mode === 'change' ? pctA(changePct(s)) : n === null ? '—' : yiA(n),
      });
    }
  }
  return { groups, tiles };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** 中文字約一個字寬 = 字級;英數字較窄,取 0.6。依方塊寬度截短,放不下就回傳空字串 */
function fit(text: string, widthPx: number, fontPx: number): string {
  const w = (ch: string) => (/[⺀-鿿＀-￯]/.test(ch) ? fontPx : fontPx * 0.6);
  let used = 0;
  let out = '';
  for (const ch of text) {
    if (used + w(ch) > widthPx) return out.length >= 2 ? out.slice(0, -1) + '…' : '';
    used += w(ch);
    out += ch;
  }
  return out;
}

/** 熱力圖畫布:依實際螢幕寬度計算版面(1 單位 = 1 個螢幕像素),文字大小與截短都以螢幕像素為準,放大縮小時不會跑出方塊。 */
function HeatCanvas({ industries, mode, full }: { industries: IndustryAgg[]; mode: Mode; full: boolean }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(0);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    setW(Math.floor(el.clientWidth));
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e!.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const wd = Math.max(280, W);
  const SURF = isDark() ? '#141e2e' : '#ffffff';
  // 手機(窄螢幕)用直式比例,方塊才夠大、字才看得清楚;全螢幕依畫面高度
  const winH = typeof window === 'undefined' ? 800 : window.innerHeight;
  const H = full ? Math.round(Math.min(wd * 0.62, winH * 0.8)) : wd < 640 ? Math.round(wd * 1.35) : Math.round(wd * 0.64);
  const FULL_VB: VB = useMemo(() => ({ x: 0, y: 0, w: wd, h: H }), [wd, H]);
  const [vb, setVb] = useState<VB>(FULL_VB);
  useEffect(() => setVb(FULL_VB), [FULL_VB]);
  const vbRef = useRef(vb);
  vbRef.current = vb;
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ dist: number } | null>(null);
  const s = wd / vb.w; // 目前每個座標單位對應的螢幕像素(= 放大倍率)
  const zoomed = s > 1.01;

  const clampVb = (v: VB): VB => {
    const w = Math.min(wd, Math.max(wd / MAX_ZOOM, v.w));
    const h = w * (H / wd);
    return { w, h, x: Math.min(wd - w, Math.max(0, v.x)), y: Math.min(H - h, Math.max(0, v.y)) };
  };
  /** 以螢幕座標 (cx, cy) 為中心縮放 factor 倍 */
  const zoomAt = (svg: SVGSVGElement, cx: number, cy: number, factor: number) => {
    const r = svg.getBoundingClientRect();
    const cur = vbRef.current;
    const fx = (cx - r.left) / r.width, fy = (cy - r.top) / r.height;
    const w = Math.min(wd, Math.max(wd / MAX_ZOOM, cur.w / factor));
    const h = w * (H / wd);
    setVb(clampVb({ x: cur.x + cur.w * fx - w * fx, y: cur.y + cur.h * fy - h * fy, w, h }));
  };
  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.current.size === 2) {
      const [a, b] = [...pts.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
      gesture.current = { dist: Math.hypot(a.x - b.x, a.y - b.y) };
    }
  };
  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const prev = pts.current.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    pts.current.set(e.pointerId, cur);
    const svg = e.currentTarget;
    if (pts.current.size >= 2 && gesture.current) {
      const [a, b] = [...pts.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (gesture.current.dist > 0 && d > 0) {
        const factor = d / gesture.current.dist;
        gesture.current.dist = d;
        zoomAt(svg, (a.x + b.x) / 2, (a.y + b.y) / 2, factor);
      }
    } else if (pts.current.size === 1 && zoomed) {
      const r = svg.getBoundingClientRect();
      const v = vbRef.current;
      setVb(clampVb({ ...v, x: v.x - ((cur.x - prev.x) / r.width) * v.w, y: v.y - ((cur.y - prev.y) / r.height) * v.h }));
    }
  };
  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    pts.current.delete(e.pointerId);
    if (pts.current.size < 2) gesture.current = null;
  };

  const { groups, tiles } = useMemo(() => layout(industries, mode, wd, H), [industries, mode, wd, H]);

  // 只畫目前看得到的方塊(放大時大幅減少要畫的數量)
  const inView = (r: Rect) => r.x + r.w >= vb.x && r.x <= vb.x + vb.w && r.y + r.h >= vb.y && r.y <= vb.y + vb.h;

  return (
    <div ref={wrap} className="relative w-full">
      {W > 0 && (
        <>
          {/* 工具列在圖的上方(右邊留位置給「全螢幕」鈕),不再疊在方塊上 */}
          <div className="mb-1.5 flex items-center justify-end gap-1 pr-24">
            <button onClick={(e) => { const svg = e.currentTarget.closest('.relative')!.querySelector('svg')!; const r = svg.getBoundingClientRect(); zoomAt(svg, r.left + r.width / 2, r.top + r.height / 2, 1.6); }} className="btn-icon !h-8 !min-h-0 !w-8 !min-w-0 !px-0 text-base leading-none" aria-label="放大">＋</button>
            <button onClick={(e) => { const svg = e.currentTarget.closest('.relative')!.querySelector('svg')!; const r = svg.getBoundingClientRect(); zoomAt(svg, r.left + r.width / 2, r.top + r.height / 2, 1 / 1.6); }} className="btn-icon !h-8 !min-h-0 !w-8 !min-w-0 !px-0 text-base leading-none" aria-label="縮小">－</button>
            {zoomed && <button onClick={() => setVb(FULL_VB)} className="btn-icon !h-8 !min-h-0 !min-w-0 !px-2 text-caption">還原</button>}
          </div>
          <svg
            width={wd}
            height={H}
            viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
            className="block select-none"
            style={{ touchAction: zoomed ? 'none' : 'pan-y' }}
            role="img"
            aria-label="全市場熱力圖"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onWheel={(e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) zoomAt(e.currentTarget, e.clientX, e.clientY, e.deltaY < 0 ? 1.25 : 0.8); }}
            onDoubleClick={() => setVb(FULL_VB)}
          >
            {groups.filter((g) => inView(g.rect)).map((g) => (
              <rect key={g.key} x={g.rect.x} y={g.rect.y} width={g.rect.w} height={g.rect.h} fill={SURF} stroke={isDark() ? '#3a4a66' : '#9aa5b5'} strokeWidth={1 / s} />
            ))}
            {tiles.filter((t) => inView(t.rect)).map((t) => {
              const wpx = t.rect.w * s, hpx = t.rect.h * s;
              const fMain = clamp(wpx / 6, 10, 15);
              const fSub = clamp(wpx / 8, 9, 12);
              const label = hpx >= fMain * 1.7 ? fit(t.label, wpx - 6, fMain) : '';
              const showSub = !!label && hpx >= fMain + fSub + 14 && fit(t.sub, wpx - 6, fSub) === t.sub;
              const cx = t.rect.x + t.rect.w / 2, cy = t.rect.y + t.rect.h / 2;
              return (
                <g key={t.key}>
                  <title>{t.title}</title>
                  <rect x={t.rect.x} y={t.rect.y} width={t.rect.w} height={t.rect.h} fill={t.fill} stroke={SURF} strokeWidth={1 / s} />
                  {label && (
                    <text x={cx} y={cy + (showSub ? -2 : fMain * 0.35) / s} textAnchor="middle" fontSize={fMain / s} fill={isDark() ? '#e5e7eb' : '#1f2937'} style={{ pointerEvents: 'none' }}>
                      {label}
                    </text>
                  )}
                  {showSub && (
                    <text x={cx} y={cy + (fSub + 2) / s} textAnchor="middle" fontSize={fSub / s} fill={isDark() ? '#cbd5e1' : '#374151'} style={{ pointerEvents: 'none' }}>
                      {t.sub}
                    </text>
                  )}
                </g>
              );
            })}
            {groups.filter((g) => inView(g.rect)).map((g) => {
              if (!(g.rect.h > HEAD + 16 && g.rect.w > 50)) return null;
              const wpx = g.rect.w * s;
              const fHead = clamp(HEAD * s * 0.6, 11, 16);
              const both = `${g.label} ${g.sub}`;
              const text = fit(both, wpx - 8, fHead) === both ? both : fit(g.label, wpx - 8, fHead);
              const bandH = HEAD - 1;
              return (
                <g key={`h-${g.key}`} style={{ pointerEvents: 'none' }}>
                  <rect x={g.rect.x + 1} y={g.rect.y + 1} width={g.rect.w - 2} height={bandH} fill={g.fill} />
                  {text && (
                    <text x={g.rect.x + 4 / s} y={g.rect.y + 1 + bandH / 2 + (fHead * 0.35) / s} fontSize={fHead / s} fontWeight={700} fill={isDark() ? '#f3f4f6' : '#111827'}>
                      {text}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </>
      )}
    </div>
  );
}

/** 全市場熱力圖:方塊大小 = 成交金額;顏色 = 漲跌幅,或法人買賣超占成交金額的比例(紅=買超/上漲、綠=賣超/下跌)。 */
export function MarketHeatmap() {
  const { data, error } = useHeatmap();
  const [mode, setMode] = useState<Mode>('change');

  const industries = useMemo(() => (data ? aggregateIndustries(data.stocks) : []), [data]);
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
    <section id="heat" className="scroll-mt-20 space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
        <div>
          <h2 className="text-h2">資金流向熱力圖</h2>
          {data && <p className="text-caption text-ink-mute">資料日 {fmtYmd(data.date)} · 更新於 {fmtUpdated(data.computedAt)}</p>}
        </div>
        {/* 手機:五個切換鈕等寬排滿一列;≥sm:靠右的鈕群 */}
        <div className="segmented flex w-full sm:inline-flex sm:w-auto" role="tablist" aria-label="熱力圖顯示方式">
          {MODES.map((m) => (
            <button
              key={m.key}
              role="tab"
              aria-selected={mode === m.key}
              onClick={() => setMode(m.key)}
              className="flex-1 whitespace-nowrap !px-1 text-body-sm sm:flex-none sm:!px-3 sm:text-sm"
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="text-sm text-warn">熱力圖載入失敗：{error}</p>}
      {!data && !error && <div className="sk-card" role="status" aria-label="載入中" />}
      {data === null && <p className="text-sm text-ink-mute">尚無熱力圖資料（每個交易日 14:40 後更新）。</p>}

      {data && (
        <>
          <ChartFrame title="資金流向熱力圖">
            {(full) => (
              <div className="card overflow-hidden p-2">
                <HeatCanvas industries={industries} mode={mode} full={full} />
              </div>
            )}
          </ChartFrame>

          <div className="flex flex-wrap items-center gap-3 text-xs text-ink-mute">
            <span className="flex items-center gap-1">
              {mode === 'change' ? '下跌' : '賣超'}
              <span className="inline-block h-2.5 w-28 rounded-sm" style={{ background: `linear-gradient(to right, ${colorOf(-1)}, ${colorOf(0)}, ${colorOf(1)})` }} />
              {mode === 'change' ? '上漲' : '買超'}
            </span>
            <span>▲ 為{mode === 'change' ? '上漲' : '買超'}、▼ 為{mode === 'change' ? '下跌' : '賣超'}（紅漲綠跌）</span>
            <span>{mode === 'change' ? `顏色最深 = 漲跌 ±${CHANGE_SAT}%` : `顏色最深 = 買賣超占成交金額 ±${FLOW_SAT * 100}%（產業標題色以 ±${FLOW_SAT * 50}% 為最深）`}</span>
            <span>方塊大小 = 成交金額(全市場 {(totalValue / 1e8).toLocaleString('zh-TW', { maximumFractionDigits: 0 })} 億，{data.stocks.length} 檔)</span>
          </div>

          {mode !== 'change' && !hasInst && <p className="text-sm text-warn">這一天的三大法人買賣超還沒公布（約 16:00 後）,請先看「漲跌幅」,稍後再回來。</p>}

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

          <details className="text-xs text-ink-mute">
            <summary className="cursor-pointer select-none">說明與來源</summary>
            <p className="mt-1">
            資料來源：證交所（個股日成交資訊、上市公司產業別、三大法人買賣超）,只含上市股票。買賣超金額 = 買賣超張數 × 1,000 × 當日收盤價，是估計值，不是法人實際成交金額。熱力圖呈現的是已經發生的成交與買賣超，不預測後續走勢，也不構成買賣建議。把滑鼠移到方塊上（手機請長按）可以看個股細節。手機、平板可以兩指張開放大、單指拖曳移動；電腦按住 Ctrl 加滾輪放大，或用右上角的＋－,連點兩下還原。
            </p>
          </details>
        </>
      )}
    </section>
  );
}
