'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

/**
 * 量容器的實際寬度。圖表照真實像素來畫（不是固定 600 寬再整張縮小），
 * 手機上的座標與標籤才會維持 10～11px，不會縮成 5px 看不清。
 */
export function useBoxWidth(fallback = 600) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const cw = Math.round(e!.contentRect.width);
      if (cw > 0) setW(cw);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/**
 * 固定版面的示意圖（viewBox 寬 vbW）在窄螢幕上會整張縮小。回傳放大倍數 s：
 * 圖裡的字用 fontSize = 原本字級 × s，手機上就維持原本大小；s 大於 1.4 代表很擠，長說明要移到圖外。
 */
export function useSvgScale(vbW: number) {
  const [ref, w] = useBoxWidth(vbW);
  return [ref, Math.min(2.4, Math.max(1, vbW / w))] as const;
}

/** 估計一段文字畫出來的寬度（中文字約等於字級，數字與英文約 0.6 倍） */
export const textW = (s: string, fs = 11) => [...s].reduce((n, ch) => n + (ch.charCodeAt(0) > 255 ? fs : fs * 0.6), 0);
/** 讓置中的文字不要超出圖表左右邊界 */
export const clampX = (x: number, s: string, lo: number, hi: number, fs = 11) => {
  const half = textW(s, fs) / 2;
  return Math.min(hi - half, Math.max(lo + half, x));
};

/**
 * 課程小工具的共用零件（預設系統）：
 * - Frame：外框與標籤（圖解／動手試試／考考你）
 * - MiniChart：模擬 K 線圖，可疊均線、水平線、斜線、標記、成交量、副圖指標
 * - Calc：輸入數字、即時算出結果（可附長條比較）
 * - ChoiceQuiz：看圖或看文字選答案，點了馬上知道對錯
 * - Timeline：時間軸圖解
 * - CandleGallery：一排 K 棒型態的圖鑑
 * 另附模擬價格產生器與 MA／MACD／KD／RSI／布林的計算。所有數字都是示意用的模擬資料。
 */

export const UP = 'rgb(var(--up))';
export const DOWN = 'rgb(var(--down))';
export const INK = 'rgb(var(--ink-soft))';
export const MUTE = 'rgb(var(--ink-mute))';
export const BRAND = 'rgb(var(--brand))';
export const WARN = 'rgb(var(--warn))';
export const GRID = 'rgb(var(--line-soft))';
export const C1 = '#e8a317'; // 黃（MA5、壓力）
export const C2 = '#3b82f6'; // 藍
export const C3 = '#a855f7'; // 紫
export const C4 = '#0e9aa7'; // 青（支撐）

export type OHLC = { o: number; h: number; l: number; c: number };

// ───────── 外框 ─────────
export function Frame({ title, children, hint }: { title: string; children: React.ReactNode; hint?: string }) {
  return (
    <figure className="mt-4 rounded-xl border border-line bg-surface p-4 shadow-sm sm:p-5">
      <figcaption className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-2.5 py-0.5 text-caption font-bold text-brand">{title}</span>
        {hint && <span className="text-caption text-ink-mute">{hint}</span>}
      </figcaption>
      {children}
    </figure>
  );
}

/** 一根 K 棒 */
export function Candle({ o, h, l, c, x, w, y }: OHLC & { x: number; w: number; y: (v: number) => number }) {
  const color = c > o ? UP : c < o ? DOWN : INK;
  const top = y(Math.max(o, c));
  const bot = y(Math.min(o, c));
  return (
    <g>
      <line x1={x} x2={x} y1={y(h)} y2={y(l)} stroke={color} strokeWidth={Math.max(1, Math.min(2, w / 6))} />
      <rect x={x - w / 2} y={top} width={w} height={Math.max(1.5, bot - top)} fill={color} rx={w > 8 ? 1.5 : 0} />
    </g>
  );
}

// ───────── 模擬資料 ─────────
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 依「轉折點」產生 K 線：anchors 為 [第幾根, 價格]，中間直線過渡再加一點雜訊 */
export function makeBars(anchors: [number, number][], seed = 7, noise = 0.012): OHLC[] {
  const r = rng(seed);
  const n = anchors[anchors.length - 1]![0] + 1;
  const closes: number[] = [];
  for (let i = 0; i < n; i++) {
    let k = 0;
    while (k < anchors.length - 2 && i > anchors[k + 1]![0]) k++;
    const [i0, p0] = anchors[k]!;
    const [i1, p1] = anchors[k + 1]!;
    const base = p0 + ((p1 - p0) * (i - i0)) / Math.max(1, i1 - i0);
    closes.push(base * (1 + (r() - 0.5) * 2 * noise));
  }
  return closes.map((c, i) => {
    const o = i === 0 ? c * (1 + (r() - 0.5) * noise) : closes[i - 1]! * (1 + (r() - 0.5) * noise * 0.6);
    const h = Math.max(o, c) * (1 + r() * noise * 0.9);
    const l = Math.min(o, c) * (1 - r() * noise * 0.9);
    return { o, h, l, c };
  });
}

/** 成交量：漲多時放大的示意量 */
export function makeVol(bars: OHLC[], seed = 3, boost: (i: number) => number = () => 1): number[] {
  const r = rng(seed);
  return bars.map((b, i) => (60 + r() * 50 + Math.abs(b.c - b.o) * 8) * boost(i));
}

// ───────── 指標 ─────────
export const sma = (a: number[], n: number) => a.map((_, i) => (i < n - 1 ? null : a.slice(i - n + 1, i + 1).reduce((s, v) => s + v, 0) / n));
export function ema(a: number[], n: number): number[] {
  const k = 2 / (n + 1);
  const out: number[] = [];
  a.forEach((v, i) => out.push(i === 0 ? v : v * k + out[i - 1]! * (1 - k)));
  return out;
}
export function macd(c: number[]) {
  const e12 = ema(c, 12);
  const e26 = ema(c, 26);
  const dif = c.map((_, i) => e12[i]! - e26[i]!);
  const dea = ema(dif, 9);
  return { dif, dea, hist: dif.map((v, i) => v - dea[i]!) };
}
export function kd(bars: OHLC[], n = 9) {
  const K: number[] = [];
  const D: number[] = [];
  bars.forEach((b, i) => {
    const w = bars.slice(Math.max(0, i - n + 1), i + 1);
    const hi = Math.max(...w.map((x) => x.h));
    const lo = Math.min(...w.map((x) => x.l));
    const rsv = hi === lo ? 50 : ((b.c - lo) / (hi - lo)) * 100;
    const k = (i === 0 ? 50 : K[i - 1]!) * (2 / 3) + rsv / 3;
    K.push(k);
    D.push((i === 0 ? 50 : D[i - 1]!) * (2 / 3) + k / 3);
  });
  return { K, D };
}
export function rsi(c: number[], n = 14): (number | null)[] {
  let g = 0;
  let l = 0;
  return c.map((v, i) => {
    if (i === 0) return null;
    const d = v - c[i - 1]!;
    if (i <= n) {
      g += Math.max(d, 0) / n;
      l += Math.max(-d, 0) / n;
      return i === n ? 100 - 100 / (1 + g / (l || 1e-9)) : null;
    }
    g = (g * (n - 1) + Math.max(d, 0)) / n;
    l = (l * (n - 1) + Math.max(-d, 0)) / n;
    return 100 - 100 / (1 + g / (l || 1e-9));
  });
}
export function boll(c: number[], n = 20, k = 2) {
  const mid = sma(c, n);
  const sd = c.map((_, i) => {
    if (i < n - 1) return null;
    const w = c.slice(i - n + 1, i + 1);
    const m = mid[i]!;
    return Math.sqrt(w.reduce((s, v) => s + (v - m) ** 2, 0) / n);
  });
  return { mid, up: mid.map((m, i) => (m === null ? null : m + k * sd[i]!)), low: mid.map((m, i) => (m === null ? null : m - k * sd[i]!)) };
}

// ───────── 模擬 K 線圖 ─────────
export type Overlay = { values: (number | null)[]; color: string; dash?: boolean; width?: number; label?: string };
export type HLine = { v: number; color: string; label?: string; dash?: boolean };
export type Seg = { i1: number; v1: number; i2: number; v2: number; color: string; dash?: boolean; width?: number };
export type Mark = { i: number; v: number; text: string; color: string; below?: boolean };
export type Zone = { i1: number; i2: number; color: string; label?: string };
export type Sub = { label: string; lines?: Overlay[]; bars?: (number | null)[]; hlines?: number[]; range?: [number, number] };
export type MiniChartProps = { bars: OHLC[]; overlays?: Overlay[]; hlines?: HLine[]; segs?: Seg[]; marks?: Mark[]; zones?: Zone[]; vol?: number[]; sub?: Sub; height?: number; compact?: boolean };

export function MiniChart({ bars, overlays = [], hlines = [], segs = [], marks = [], zones = [], vol, sub, height = 220, compact = false }: MiniChartProps) {
  const [box, W] = useBoxWidth();
  // 窄螢幕時高度跟著縮，但不低於 6 成，避免圖變得又高又擠
  const k = Math.min(1, Math.max(0.6, W / 600));
  const padR = compact ? 6 : 44;
  // 區塊標籤（例如「訊號日」「之後 10 天」）放在圖上方專用的一條，不壓到 K 棒
  const zoneT = zones.some((z) => z.label) ? 16 : 0;
  const padT = (marks.some((m) => !m.below) ? 24 : 14) + zoneT;
  const volH = vol ? Math.round(46 * k) : 0;
  const subH = sub ? Math.round(90 * k) : 0;
  const mainH = Math.round(height * k);
  // 標在 K 棒下方的標籤（例如「▲ 最低」）要預留空間，不然會被圖的下緣切掉
  const markB = marks.some((m) => m.below) ? 24 : 0;
  const totalH = padT + mainH + markB + (vol ? volH + 6 : 0) + (sub ? subH + 18 : 0) + 6;
  const n = bars.length;
  const step = (W - padR - 4) / n;
  const x = (i: number) => 4 + step * (i + 0.5);
  const vals = [...bars.flatMap((b) => [b.h, b.l]), ...overlays.flatMap((o) => o.values.filter((v): v is number => v !== null)), ...hlines.map((h) => h.v), ...segs.flatMap((s) => [s.v1, s.v2])];
  const hi = Math.max(...vals);
  const lo = Math.min(...vals);
  const pad = (hi - lo) * 0.06 || 1;
  const y = (v: number) => padT + ((hi + pad - v) / (hi - lo + pad * 2)) * mainH;
  const path = (vs: (number | null)[], yy: (v: number) => number) => {
    let d = '';
    vs.forEach((v, i) => {
      if (v === null) return;
      d += `${d && vs[i - 1] !== null && vs[i - 1] !== undefined ? 'L' : 'M'}${x(i).toFixed(1)},${yy(v).toFixed(1)}`;
    });
    return d;
  };
  const ticks = compact ? [] : [hi, (hi + lo) / 2, lo];
  const vTop = padT + mainH + markB + 6;
  const vMax = vol ? Math.max(...vol) : 1;
  const sTop = vTop + (vol ? volH + 6 : 0) + 18;
  const sVals = sub ? [...(sub.lines ?? []).flatMap((l) => l.values.filter((v): v is number => v !== null)), ...(sub.bars ?? []).filter((v): v is number => v !== null), ...(sub.hlines ?? [])] : [0];
  const sHi = sub?.range ? sub.range[1] : Math.max(...sVals);
  const sLo = sub?.range ? sub.range[0] : Math.min(...sVals);
  const sy = (v: number) => sTop + ((sHi - v) / (sHi - sLo || 1)) * subH;
  const fmt = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(1));
  return (
    <div ref={box}>
    <svg viewBox={`0 0 ${W} ${totalH}`} className="block w-full" role="img" aria-label="模擬 K 線圖">
      {zones.map((z, i) => (
        <g key={i}>
          <rect x={x(z.i1) - step / 2} y={padT - zoneT} width={x(z.i2) - x(z.i1) + step} height={mainH + zoneT} fill={z.color} opacity={z.i1 === z.i2 ? 0.3 : 0.12} />
          {z.label && (
            <text x={clampX((x(z.i1) + x(z.i2)) / 2, z.label, 2, W - padR)} y={padT - zoneT + 12} textAnchor="middle" className="text-[11px] font-bold" style={{ fill: z.color }}>
              {z.label}
            </text>
          )}
        </g>
      ))}
      {ticks.map((t, i) => (
        <g key={i}>
          <line x1={4} x2={W - padR} y1={y(t)} y2={y(t)} stroke={GRID} />
          <text x={W - padR + 4} y={y(t) + 4} className="text-[10px]" style={{ fill: MUTE }}>
            {fmt(t)}
          </text>
        </g>
      ))}
      {bars.map((b, i) => (
        <Candle key={i} {...b} x={x(i)} w={Math.max(1.5, step * 0.62)} y={y} />
      ))}
      {overlays.map((o, i) => (
        <path key={i} d={path(o.values, y)} fill="none" stroke={o.color} strokeWidth={o.width ?? 1.6} strokeDasharray={o.dash ? '4 3' : undefined} />
      ))}
      {hlines.map((h, i) => (
        <g key={i}>
          <line x1={4} x2={W - padR} y1={y(h.v)} y2={y(h.v)} stroke={h.color} strokeWidth={1.5} strokeDasharray={h.dash === false ? undefined : '5 4'} />
          {h.label && (
            <text x={8} y={y(h.v) - 4} className="text-[11px] font-bold" style={{ fill: h.color }}>
              {h.label}
            </text>
          )}
        </g>
      ))}
      {segs.map((s, i) => (
        <line key={i} x1={x(s.i1)} y1={y(s.v1)} x2={x(s.i2)} y2={y(s.v2)} stroke={s.color} strokeWidth={s.width ?? 2} strokeDasharray={s.dash ? '5 4' : undefined} />
      ))}
      {marks.map((m, i) => {
        // 小三角形尖端對準那根 K 棒的最高／最低點，文字放在三角形正上方（或正下方）
        const px = x(m.i);
        const py = y(m.v);
        const tri = m.below ? `${px},${py + 3} ${px - 4.5},${py + 10} ${px + 4.5},${py + 10}` : `${px},${py - 3} ${px - 4.5},${py - 10} ${px + 4.5},${py - 10}`;
        return (
          <g key={i}>
            <polygon points={tri} style={{ fill: m.color }} />
            <text x={clampX(px, m.text, 2, W - padR)} y={m.below ? py + 23 : py - 14} textAnchor="middle" className="text-[11px] font-bold" style={{ fill: m.color }}>
              {m.text}
            </text>
          </g>
        );
      })}
      {vol &&
        vol.map((v, i) => {
          const b = bars[i]!;
          const hgt = (v / vMax) * volH;
          return <rect key={i} x={x(i) - step * 0.31} y={vTop + volH - hgt} width={Math.max(1.5, step * 0.62)} height={hgt} fill={b.c >= b.o ? UP : DOWN} opacity={0.55} />;
        })}
      {sub && (
        <g>
          <text x={6} y={sTop - 5} className="text-[11px] font-bold" style={{ fill: INK }}>
            {sub.label}
          </text>
          {(sub.hlines ?? []).map((h, i) => (
            <g key={i}>
              <line x1={4} x2={W - padR} y1={sy(h)} y2={sy(h)} stroke={MUTE} strokeDasharray="3 3" opacity={0.7} />
              {!compact && (
                <text x={W - padR + 4} y={sy(h) + 4} className="text-[10px]" style={{ fill: MUTE }}>
                  {h}
                </text>
              )}
            </g>
          ))}
          {(sub.bars ?? []).map((v, i) => {
            if (v === null) return null;
            const z = sy(0);
            return <rect key={i} x={x(i) - step * 0.31} y={Math.min(z, sy(v))} width={Math.max(1.5, step * 0.62)} height={Math.abs(sy(v) - z)} fill={v >= 0 ? UP : DOWN} opacity={0.7} />;
          })}
          {(sub.lines ?? []).map((o, i) => (
            <path key={i} d={path(o.values, sy)} fill="none" stroke={o.color} strokeWidth={o.width ?? 1.5} />
          ))}
        </g>
      )}
    </svg>
    </div>
  );
}

/** 圖例一行 */
export function Legend({ items }: { items: { color: string; label: string; dash?: boolean }[] }) {
  return (
    <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-caption text-ink-soft">
      {items.map((it) => (
        <span key={it.label} className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0 w-4 border-t-2" style={{ borderColor: it.color, borderTopStyle: it.dash ? 'dashed' : 'solid' }} />
          {it.label}
        </span>
      ))}
    </p>
  );
}

/** 滑桿一列 */
export function Slider({ label, value, min, max, step = 1, onChange, unit = '' }: { label: string; value: number; min: number; max: number; step?: number; onChange: (n: number) => void; unit?: string }) {
  return (
    // 手機：上排「名稱＋數值」、下排整條滑桿；平板以上：三欄同一列
    <label className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-body-sm sm:grid-cols-[6rem_minmax(0,1fr)_auto]">
      <span className="text-ink-soft">{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="col-span-2 row-start-2 w-full min-w-0 accent-[rgb(var(--brand))] sm:col-span-1 sm:col-start-2 sm:row-start-1" />
      <span className="num text-right font-medium text-ink sm:col-start-3 sm:row-start-1">
        {value}
        {unit}
      </span>
    </label>
  );
}

// ───────── 計算機 ─────────
export type Field = { key: string; label: string; def: number; min: number; max: number; step?: number; unit?: string };
export type Out = { label: string; value: string; tone?: 'up' | 'down' | 'brand' | 'warn'; big?: boolean };
export function Calc({ title = '動手試試', hint = '拉動滑桿或直接改數字，結果會馬上更新', fields, compute, bars, note }: { title?: string; hint?: string; fields: Field[]; compute: (v: Record<string, number>) => Out[]; bars?: (v: Record<string, number>) => { label: string; value: number; color: string; text?: string }[]; note?: (v: Record<string, number>) => string }) {
  const [v, setV] = useState<Record<string, number>>(() => Object.fromEntries(fields.map((f) => [f.key, f.def])));
  const out = compute(v);
  const bs = bars?.(v);
  const bMax = bs ? Math.max(...bs.map((b) => Math.abs(b.value)), 1e-9) : 1;
  const tone = (t?: Out['tone']) => (t === 'up' ? 'text-up' : t === 'down' ? 'text-down' : t === 'warn' ? 'text-warn' : t === 'brand' ? 'text-brand' : 'text-ink');
  return (
    <Frame title={title} hint={hint}>
      <div className="space-y-4">
        <div className="space-y-2.5">
          {fields.map((f) => (
            // 手機：上排「名稱＋輸入框」、下排整條滑桿；平板以上：三欄同一列
            <div key={f.key} className="grid grid-cols-[minmax(0,1fr)_7rem] items-center gap-x-3 gap-y-1 text-body-sm sm:grid-cols-[minmax(4.5rem,7rem)_minmax(0,1fr)_7rem]">
              <span className="text-ink-soft">{f.label}</span>
              <input type="range" min={f.min} max={f.max} step={f.step ?? 1} value={v[f.key]} onChange={(e) => setV({ ...v, [f.key]: Number(e.target.value) })} className="col-span-2 row-start-2 w-full min-w-0 accent-[rgb(var(--brand))] sm:col-span-1 sm:col-start-2 sm:row-start-1" aria-label={f.label} />
              <span className="flex min-w-0 items-center gap-1 sm:col-start-3 sm:row-start-1">
                <input type="number" value={v[f.key]} step={f.step ?? 1} onChange={(e) => setV({ ...v, [f.key]: Number(e.target.value) })} className="num w-full min-w-0 rounded border border-line bg-surface px-1.5 py-1 text-right text-body-sm" aria-label={`${f.label}數值`} />
                {f.unit && <span className="shrink-0 text-caption text-ink-mute">{f.unit}</span>}
              </span>
            </div>
          ))}
        </div>
        <div className="space-y-2">
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {out.map((o) => (
              <div key={o.label} className={`rounded-lg bg-paper px-3 py-2 ${o.big ? 'col-span-2 sm:col-span-3' : ''}`}>
                <dt className="text-caption text-ink-mute">{o.label}</dt>
                <dd className={`num font-bold ${o.big ? 'text-2xl' : 'text-lg'} ${tone(o.tone)}`}>{o.value}</dd>
              </div>
            ))}
          </dl>
          {bs && (
            <div className="space-y-1.5 pt-1">
              {bs.map((b) => (
                <div key={b.label} className="grid grid-cols-[minmax(4rem,6.5rem)_1fr_5.5rem] items-center gap-2 text-caption">
                  <span className="text-ink-soft">{b.label}</span>
                  <span className="h-3 rounded-sm bg-paper">
                    <span className="block h-3 rounded-sm" style={{ width: `${Math.max(0, (Math.abs(b.value) / bMax) * 100)}%`, background: b.color }} />
                  </span>
                  <span className="num text-right text-ink">{b.text ?? b.value.toFixed(1)}</span>
                </div>
              ))}
            </div>
          )}
          {note && <p className="rounded-md bg-brand-soft/60 px-3 py-2 text-body-sm leading-6 text-ink">{note(v)}</p>}
        </div>
      </div>
    </Frame>
  );
}

// ───────── 選擇題 ─────────
export type ChoiceItem = { q: string; options: string[]; answer: number; why: string; chart?: MiniChartProps };
export function ChoiceQuiz({ items, cols = 3 }: { items: ChoiceItem[]; cols?: 1 | 2 | 3 }) {
  const [picked, setPicked] = useState<(number | null)[]>(items.map(() => null));
  const score = picked.filter((p, i) => p === items[i]!.answer).length;
  const doneAll = picked.every((p) => p !== null);
  const grid = cols === 1 ? '' : cols === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3';
  return (
    <Frame title="考考你" hint={doneAll ? `答對 ${score}／${items.length} 題` : '點選你覺得對的答案'}>
      <ol className={`grid gap-4 ${grid}`}>
        {items.map((item, i) => {
          const p = picked[i];
          return (
            <li key={i} className="flex flex-col gap-2 rounded-lg border border-line-soft bg-paper/50 p-3">
              {item.chart && <MiniChart compact height={110} {...item.chart} />}
              <p className="text-body-sm font-medium leading-6 text-ink">
                {i + 1}. {item.q}
              </p>
              <div className="flex flex-col gap-1.5">
                {item.options.map((opt, j) => {
                  const right = j === item.answer;
                  const cls = p === null || p === undefined ? 'border-line bg-surface hover:border-brand' : right ? 'border-brand bg-brand-soft font-medium text-brand' : p === j ? 'border-warn-line bg-warn-soft text-warn' : 'border-line-soft bg-surface text-ink-mute';
                  return (
                    <button key={j} disabled={p !== null} onClick={() => setPicked((prev) => prev.map((x, k) => (k === i ? j : x)))} className={`min-h-10 rounded-md border px-3 py-1.5 text-left text-body-sm transition-colors ${cls}`}>
                      {p !== null && right ? '✓ ' : p === j ? '✗ ' : ''}
                      {opt}
                    </button>
                  );
                })}
              </div>
              {p !== null && <p className="text-caption leading-5 text-ink-soft">{item.why}</p>}
            </li>
          );
        })}
      </ol>
      {doneAll && (
        <button onClick={() => setPicked(items.map(() => null))} className="mt-3 text-body-sm text-brand hover:underline">
          再做一次
        </button>
      )}
    </Frame>
  );
}

// ───────── 時間軸 ─────────
export function Timeline({ title = '圖解', hint, items }: { title?: string; hint?: string; items: { t: string; label: string; desc?: string; tone?: 'brand' | 'mute' | 'warn' }[] }) {
  return (
    <Frame title={title} hint={hint}>
      <ol className="relative ml-2 space-y-3 border-l-2 border-line pl-5">
        {items.map((it) => (
          <li key={it.t + it.label} className="relative">
            <span className={`absolute -left-[1.72rem] top-1 h-3 w-3 rounded-full border-2 border-surface ${it.tone === 'mute' ? 'bg-ink-faint' : it.tone === 'warn' ? 'bg-warn' : 'bg-brand'}`} />
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="num font-bold text-ink">{it.t}</span>
              <span className="font-medium text-ink">{it.label}</span>
            </p>
            {it.desc && <p className="text-body-sm leading-6 text-ink-soft">{it.desc}</p>}
          </li>
        ))}
      </ol>
    </Frame>
  );
}

// ───────── K 棒圖鑑 ─────────
export function CandleGallery({ hint, items }: { hint?: string; items: { name: string; bars: OHLC[]; desc: string; tone: 'up' | 'down' | 'mute' }[] }) {
  return (
    <Frame title="圖解" hint={hint}>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {items.map((it) => {
          const hi = Math.max(...it.bars.map((b) => b.h));
          const lo = Math.min(...it.bars.map((b) => b.l));
          const y = (v: number) => 8 + ((hi - v) / (hi - lo || 1)) * 84;
          const n = it.bars.length;
          return (
            <li key={it.name} className="flex flex-col items-center gap-1 rounded-lg border border-line-soft bg-paper/50 p-2 text-center">
              <svg viewBox="0 0 100 100" className="h-24 w-24" role="img" aria-label={it.name}>
                {it.bars.map((b, i) => (
                  <Candle key={i} {...b} x={50 + (i - (n - 1) / 2) * 24} w={14} y={y} />
                ))}
              </svg>
              <span className={`text-body-sm font-bold ${it.tone === 'up' ? 'text-up' : it.tone === 'down' ? 'text-down' : 'text-ink'}`}>{it.name}</span>
              <span className="text-caption leading-5 text-ink-soft">{it.desc}</span>
            </li>
          );
        })}
      </ul>
    </Frame>
  );
}

/** 帶滑桿的模擬圖：params 變化時重算圖 */
export function ChartLab({ title = '動手試試', hint, sliders, render, legend, note }: { title?: string; hint?: string; sliders: { key: string; label: string; def: number; min: number; max: number; step?: number; unit?: string }[]; render: (v: Record<string, number>) => MiniChartProps; legend?: (v: Record<string, number>) => { color: string; label: string; dash?: boolean }[]; note?: (v: Record<string, number>) => string }) {
  const [v, setV] = useState<Record<string, number>>(() => Object.fromEntries(sliders.map((s) => [s.key, s.def])));
  const props = useMemo(() => render(v), [render, v]);
  return (
    <Frame title={title} hint={hint}>
      <MiniChart {...props} />
      {legend && <Legend items={legend(v)} />}
      {sliders.length > 0 && (
        <div className="mt-3 space-y-2">
          {sliders.map((s) => (
            <Slider key={s.key} label={s.label} value={v[s.key]!} min={s.min} max={s.max} step={s.step} unit={s.unit} onChange={(n) => setV({ ...v, [s.key]: n })} />
          ))}
        </div>
      )}
      {note && <p className="mt-3 rounded-md bg-brand-soft/60 px-3 py-2 text-body-sm leading-6 text-ink">{note(v)}</p>}
    </Frame>
  );
}

// ───────── 時間序列（長條或折線） ─────────
export type Series = { name: string; color?: string; values: (number | null)[] };
export function SeriesChart({ labels, series, kind = 'line', refs = [], marks = [], unit = '', height: height0 = 170, signColor = false, digits = 1 }: { labels: string[]; series: Series[]; kind?: 'line' | 'bar'; refs?: { v: number; label?: string; color?: string }[]; marks?: { i: number; text: string; color?: string }[]; unit?: string; height?: number; signColor?: boolean; digits?: number }) {
  const [box, W] = useBoxWidth();
  const height = Math.round(height0 * Math.min(1, Math.max(0.65, W / 600)));
  const padL = 4;
  const padR = 48;
  const padT = 18;
  const n = labels.length;
  const step = (W - padL - padR) / Math.max(1, n);
  // 長條圖名字一行放不下時，改成上下交錯兩行，每根長條都有名字
  const stagger = kind === 'bar' && n > 2 && labels.some((l) => textW(l, 10) + 6 > step) && labels.every((l) => textW(l, 10) + 6 <= step * 2);
  const padB = stagger ? 34 : 22;
  const x = (i: number) => padL + step * (i + 0.5);
  const all = [...series.flatMap((s) => s.values.filter((v): v is number => v !== null)), ...refs.map((r) => r.v), ...(kind === 'bar' ? [0] : [])];
  let hi = Math.max(...all);
  let lo = Math.min(...all);
  const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.1 || 1;
  hi += pad;
  lo = kind === 'bar' && lo >= 0 ? 0 : lo - pad;
  const y = (v: number) => padT + ((hi - v) / (hi - lo)) * height;
  const fmt = (v: number) => `${v.toLocaleString('zh-TW', { maximumFractionDigits: digits })}${unit}`;
  // 標籤放得下才全部顯示；放不下就只標頭、中、尾
  const fits = labels.reduce((s, l) => s + textW(l, 10) + 8, 0) <= W - padL - padR;
  const tickIdx = ((n <= 6 || kind === 'bar') && fits) || stagger ? labels.map((_, i) => i) : n <= 2 ? labels.map((_, i) => i) : [0, Math.round((n - 1) / 2), n - 1];
  const bw = Math.max(2, (step * 0.7) / (kind === 'bar' ? series.length : 1));
  return (
    <div ref={box}>
      <svg viewBox={`0 0 ${W} ${padT + height + padB}`} className="block w-full" role="img" aria-label={series.map((s) => s.name).join('、')}>
        {[hi - pad, (hi + lo) / 2, lo + (kind === 'bar' && lo === 0 ? 0 : pad)].map((t, i) => (
          <g key={i}>
            <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke={GRID} />
            <text x={W - padR + 4} y={y(t) + 4} className="text-[10px]" style={{ fill: MUTE }}>
              {fmt(t)}
            </text>
          </g>
        ))}
        {kind === 'bar'
          ? series.map((s, si) =>
              s.values.map((v, i) => {
                if (v === null) return null;
                const base = y(Math.max(0, lo));
                const color = signColor ? (v >= 0 ? UP : DOWN) : (s.color ?? BRAND);
                return <rect key={`${si}-${i}`} x={x(i) - (bw * series.length) / 2 + bw * si} y={Math.min(base, y(v))} width={bw - 1} height={Math.max(1, Math.abs(base - y(v)))} fill={color} opacity={0.85} rx={1} />;
              }),
            )
          : series.map((s, si) => {
              let d = '';
              s.values.forEach((v, i) => {
                if (v === null) return;
                d += `${d && s.values[i - 1] !== null && s.values[i - 1] !== undefined ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
              });
              return <path key={si} d={d} fill="none" stroke={s.color ?? BRAND} strokeWidth={2} />;
            })}
        {/* 參考線畫在長條之後，才不會被長條蓋住 */}
        {refs.map((r, i) => (
          <g key={`r${i}`}>
            <line x1={padL} x2={W - padR} y1={y(r.v)} y2={y(r.v)} stroke={r.color ?? INK} strokeDasharray="5 4" strokeWidth={1.3} />
            {r.label && (
              <text x={padL + 4} y={y(r.v) - 5} className="text-[11px] font-bold" style={{ fill: r.color ?? INK, paintOrder: 'stroke', stroke: 'rgb(var(--surface))', strokeWidth: 4, strokeLinejoin: 'round' }}>
                {r.label}
              </text>
            )}
          </g>
        ))}
        {marks.map((m, i) => {
          const v = series[0]!.values[m.i];
          if (v === null || v === undefined) return null;
          return (
            <g key={`m${i}`}>
              <circle cx={x(m.i)} cy={y(v)} r={4} fill={m.color ?? WARN} />
              <text x={clampX(x(m.i), m.text, padL, W - padR)} y={y(v) - 9} textAnchor="middle" className="text-[11px] font-bold" style={{ fill: m.color ?? WARN }}>
                {m.text}
              </text>
            </g>
          );
        })}
        {tickIdx.map((i) => (
          <text key={`t${i}`} x={x(i)} y={padT + height + 16 + (stagger && i % 2 ? 13 : 0)} textAnchor={tickIdx.length < n && i === 0 ? 'start' : tickIdx.length < n && i === n - 1 ? 'end' : 'middle'} className="text-[10px]" style={{ fill: MUTE }}>
            {labels[i]}
          </text>
        ))}
      </svg>
      {series.length > 1 && <Legend items={series.map((s) => ({ color: s.color ?? BRAND, label: s.name }))} />}
    </div>
  );
}

// ───────── 卡片、步驟、比較表、檢查清單 ─────────
export function CardGrid({ title = '圖解', hint, items, cols = 3 }: { title?: string; hint?: string; items: { icon: string; title: string; desc: string; tag?: string }[]; cols?: 2 | 3 }) {
  return (
    <Frame title={title} hint={hint}>
      <ul className={`grid gap-3 sm:grid-cols-2 ${cols === 3 ? 'lg:grid-cols-3' : ''}`}>
        {items.map((it) => (
          <li key={it.title} className="flex gap-3 rounded-lg border border-line-soft bg-paper/50 p-3">
            <span className="text-2xl leading-none" aria-hidden="true">
              {it.icon}
            </span>
            <div className="min-w-0">
              <p className="flex flex-wrap items-baseline gap-x-2 font-bold text-ink">
                {it.title}
                {it.tag && <span className="text-caption font-medium text-brand">{it.tag}</span>}
              </p>
              <p className="mt-0.5 text-body-sm leading-6 text-ink-soft">{it.desc}</p>
            </div>
          </li>
        ))}
      </ul>
    </Frame>
  );
}

export function Steps({ title = '圖解', hint, items }: { title?: string; hint?: string; items: { title: string; desc: string; icon?: string }[] }) {
  return (
    <Frame title={title} hint={hint}>
      <ol className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
        {items.map((it, i) => (
          <li key={it.title} className="flex flex-1 flex-col sm:min-w-0 sm:flex-row sm:items-stretch">
            <div className="flex-1 rounded-lg border border-line-soft bg-paper/50 p-3">
              <p className="flex items-center gap-2 font-bold text-ink sm:flex-col sm:items-start sm:gap-1.5">
                <span className="num inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand text-caption text-white">{it.icon ?? i + 1}</span>
                {it.title}
              </p>
              <p className="mt-1 text-body-sm leading-6 text-ink-soft">{it.desc}</p>
            </div>
            {i < items.length - 1 && (
              <span className="self-center px-1 text-ink-mute" aria-hidden="true">
                <span className="sm:hidden">↓</span>
                <span className="hidden sm:inline">→</span>
              </span>
            )}
          </li>
        ))}
      </ol>
    </Frame>
  );
}

export function CompareTable({ title = '圖解', hint, head, rows }: { title?: string; hint?: string; head: string[]; rows: string[][] }) {
  return (
    <Frame title={title} hint={hint}>
      {/* 手機：每一列變成一張小卡，不用左右滑 */}
      <div className="space-y-2 sm:hidden">
        {rows.map((r, i) => (
          <div key={i} className="rounded-lg bg-paper px-3 py-2.5">
            <p className="font-bold text-ink">{r[0]}</p>
            <dl className="mt-1 space-y-1 text-body-sm leading-6">
              {r.slice(1).map((c, j) => (
                <div key={j} className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-2">
                  <dt className="text-ink-mute">{head[j + 1]}</dt>
                  <dd className="text-ink">{c}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
      <div className="hidden overflow-x-auto sm:block">
        <table className="w-full border-collapse text-body-sm">
          <thead>
            <tr>
              {head.map((h, i) => (
                <th key={i} className={`border-b-2 border-line px-2 py-2 text-left font-bold ${i === 0 ? 'text-ink-mute' : 'text-ink'}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-b border-line-soft">
                {r.map((c, j) => (
                  <td key={j} className={`px-2 py-2 align-top leading-6 ${j === 0 ? 'font-medium text-ink-soft' : 'text-ink'}`}>
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Frame>
  );
}

export function Checklist({ title = '動手試試', hint = '勾選符合的項目', items, result }: { title?: string; hint?: string; items: string[]; result: (n: number, total: number, checked: boolean[]) => string }) {
  const [c, setC] = useState(items.map(() => false));
  const n = c.filter(Boolean).length;
  return (
    <Frame title={title} hint={hint}>
      <ul className="space-y-1.5">
        {items.map((it, i) => (
          <li key={it}>
            <label className={`flex min-h-10 cursor-pointer items-start gap-2.5 rounded-md border px-3 py-2 text-body-sm leading-6 transition-colors ${c[i] ? 'border-brand bg-brand-soft text-ink' : 'border-line-soft bg-surface text-ink-soft hover:border-line-strong'}`}>
              <input type="checkbox" checked={c[i]} onChange={() => setC(c.map((x, k) => (k === i ? !x : x)))} className="mt-1 accent-[rgb(var(--brand))]" />
              {it}
            </label>
          </li>
        ))}
      </ul>
      <p className="mt-3 rounded-md bg-brand-soft/60 px-3 py-2 text-body-sm leading-6 text-ink">
        <span className="num font-bold">
          {n}／{items.length}
        </span>
        　{result(n, items.length, c)}
      </p>
    </Frame>
  );
}

/** 數值量尺：把一個數字放在分段色帶上（例如景氣燈號、PMI 50 分界） */
export function Gauge({ min, max, value, bands, unit = '' }: { min: number; max: number; value: number; bands: { to: number; color: string; label: string }[]; unit?: string }) {
  const pct = (v: number) => ((Math.min(max, Math.max(min, v)) - min) / (max - min)) * 100;
  let from = min;
  return (
    <div className="pt-6">
      <div className="relative flex h-4 overflow-hidden rounded-full">
        {bands.map((b) => {
          const w = pct(b.to) - pct(from);
          from = b.to;
          return <span key={b.label} style={{ width: `${w}%`, background: b.color }} title={b.label} />;
        })}
      </div>
      <div className="relative h-0">
        <span className="absolute -top-[2.1rem] -translate-x-1/2 whitespace-nowrap rounded bg-ink px-1.5 text-caption font-bold text-paper" style={{ left: `${pct(value)}%` }}>
          {value}
          {unit} ▼
        </span>
      </div>
      <div className="mt-1 flex text-caption text-ink-soft">
        {(() => {
          let f = min;
          return bands.map((b) => {
            const w = pct(b.to) - pct(f);
            f = b.to;
            return (
              <span key={b.label} style={{ width: `${w}%` }} className="truncate text-center">
                {b.label}
              </span>
            );
          });
        })()}
      </div>
    </div>
  );
}
