'use client';

import { useState } from 'react';
import type { WidgetId } from '@/lib/lessons-types';
import { BASICS } from './w-basics';
import { FUND } from './w-fund';
import { TECH } from './w-tech';
import { CHIPS } from './w-chips';
import { PATTERN } from './w-pattern';
import { MACRO } from './w-macro';
import { LATER } from './w-later';
import { useSvgScale } from './kit';

const REGISTRY: Record<string, () => React.ReactNode> = { ...BASICS, ...FUND, ...TECH, ...CHIPS, ...PATTERN, ...MACRO, ...LATER };

/**
 * 課程裡的互動小工具與圖解。課程資料用 section.widget 指定要放哪一個。
 * 顏色照台股習慣：紅＝收盤比開盤高、綠＝收盤比開盤低。
 */
export function LessonWidget({ id }: { id: WidgetId }) {
  if (id === 'candle-anatomy') return <CandleAnatomy />;
  if (id === 'candle-builder') return <CandleBuilder />;
  if (id === 'candle-quiz') return <CandleQuiz />;
  if (id.startsWith('shot:')) return <Shot name={id.slice(5)} />;
  const W = REGISTRY[id];
  return W ? <W /> : null;
}

const UP = 'rgb(var(--up))';
const DOWN = 'rgb(var(--down))';
const INK = 'rgb(var(--ink-soft))';

/** 畫一根 K 棒（SVG）。價格換成 y 座標：lo～hi 對應 bottom～top */
function Candle({ o, h, l, c, x, w, y }: { o: number; h: number; l: number; c: number; x: number; w: number; y: (v: number) => number }) {
  const color = c > o ? UP : c < o ? DOWN : INK;
  const top = y(Math.max(o, c));
  const bot = y(Math.min(o, c));
  return (
    <g>
      <line x1={x} x2={x} y1={y(h)} y2={y(l)} stroke={color} strokeWidth={2} />
      <rect x={x - w / 2} y={top} width={w} height={Math.max(2, bot - top)} fill={color} rx={2} />
    </g>
  );
}

function Frame({ title, children, hint }: { title: string; children: React.ReactNode; hint?: string }) {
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

/** 圖解：一根紅 K 和一根綠 K，標出開高低收與實體、影線 */
function CandleAnatomy() {
  const y = (v: number) => 20 + (110 - v) * 12; // 110 在最上、97 在最下
  // 手機上圖會縮小，字依縮小比例放大回原本的大小
  const [box, s] = useSvgScale(360);
  const label = 'fill-[rgb(var(--ink-soft))]';
  const fs = { fontSize: 11 * s };
  const one = (cx: number, o: number, h: number, l: number, c: number, name: string, color: string) => (
    <g>
      <Candle o={o} h={h} l={l} c={c} x={cx} w={34} y={y} />
      <text x={cx} y={205} textAnchor="middle" className="font-bold" style={{ fill: color, fontSize: 13 * s }}>
        {name}
      </text>
      {/* 標註線與文字 */}
      {[
        [h, `最高 ${h}`],
        [Math.max(o, c), `${c > o ? '收盤' : '開盤'} ${Math.max(o, c)}`],
        [Math.min(o, c), `${c > o ? '開盤' : '收盤'} ${Math.min(o, c)}`],
        [l, `最低 ${l}`],
      ].map(([v, t]) => (
        <g key={String(t)}>
          <line x1={cx + 20} x2={cx + 34} y1={y(v as number)} y2={y(v as number)} stroke="rgb(var(--line-strong))" strokeDasharray="2 2" />
          <text x={cx + 38} y={y(v as number) + 4} className={label} style={fs}>
            {t}
          </text>
        </g>
      ))}
    </g>
  );
  return (
    <Frame title="圖解" hint="實體＝開盤到收盤；影線＝最高與最低">
      <div ref={box} className="mx-auto w-full max-w-[460px]">
      <svg viewBox="0 0 360 215" className="block w-full" role="img" aria-label="紅 K 與綠 K 的構造圖">
        {one(70, 101, 108, 98, 105, '紅 K（收＞開）', UP)}
        {one(230, 106, 109, 99, 102, '綠 K（收＜開）', DOWN)}
        <text x={70 - 24} y={y(106.5)} textAnchor="end" className={label} style={fs}>上影線</text>
        <text x={70 - 24} y={y(103)} textAnchor="end" className={label} style={fs}>實體</text>
        <text x={70 - 24} y={y(99.5) + 4} textAnchor="end" className={label} style={fs}>下影線</text>
      </svg>
      </div>
    </Frame>
  );
}

/** 動手做：拉四個價格，看 K 棒怎麼變 */
function CandleBuilder() {
  const [o, setO] = useState(100);
  const [h, setH] = useState(106);
  const [l, setL] = useState(98);
  const [c, setC] = useState(104);
  // 保持合理：最高 ≥ 開、收；最低 ≤ 開、收
  const hi = Math.max(h, o, c);
  const lo = Math.min(l, o, c);
  const y = (v: number) => 14 + (112 - v) * 11;
  const kind = c > o ? '紅 K：收盤比開盤高' : c < o ? '綠 K：收盤比開盤低' : '十字線：收盤等於開盤，多空拉鋸';
  const upper = hi - Math.max(o, c);
  const lower = Math.min(o, c) - lo;
  const note =
    upper >= 3 && upper > Math.abs(c - o) ? '上影線很長：價格曾經衝高，後來被賣壓拉回。' : lower >= 3 && lower > Math.abs(c - o) ? '下影線很長：價格曾經跌深，後來有買盤撐回來。' : Math.abs(c - o) >= 5 ? '實體很長：開盤到收盤一路走同一個方向，力道明顯。' : '試著把「收盤」拉到比「開盤」低，看看顏色怎麼變。';
  const slider = (name: string, v: number, set: (n: number) => void) => (
    <label className="grid grid-cols-[3.5rem_minmax(0,1fr)_3rem] items-center gap-2 text-body-sm">
      <span className="text-ink-soft">{name}</span>
      <input type="range" min={92} max={112} step={1} value={v} onChange={(e) => set(Number(e.target.value))} className="w-full min-w-0 accent-[rgb(var(--brand))]" />
      <span className="num text-right font-medium text-ink">{v}</span>
    </label>
  );
  return (
    <Frame title="動手試試" hint="拉動滑桿，K 棒會跟著變">
      <div className="grid items-center gap-4 sm:grid-cols-[160px_1fr]">
        <svg viewBox="0 0 160 250" className="mx-auto block h-56 w-auto" role="img" aria-label={`開 ${o}、高 ${hi}、低 ${lo}、收 ${c} 的 K 棒`}>
          {[92, 96, 100, 104, 108, 112].map((v) => (
            <g key={v}>
              <line x1={30} x2={150} y1={y(v)} y2={y(v)} stroke="rgb(var(--line-soft))" />
              <text x={24} y={y(v) + 4} textAnchor="end" className="fill-[rgb(var(--ink-mute))] text-[10px]">
                {v}
              </text>
            </g>
          ))}
          <Candle o={o} h={hi} l={lo} c={c} x={90} w={40} y={y} />
        </svg>
        <div className="space-y-2.5">
          {slider('開盤', o, setO)}
          {slider('最高', h, setH)}
          {slider('最低', l, setL)}
          {slider('收盤', c, setC)}
          <p className={`rounded-md px-3 py-2 text-body-sm font-medium ${c > o ? 'bg-up-soft text-up-ink' : c < o ? 'bg-down-soft text-down-ink' : 'bg-paper text-ink'}`}>{kind}</p>
          <p className="text-body-sm leading-6 text-ink-soft">{note}</p>
        </div>
      </div>
    </Frame>
  );
}

/** 考考你：看圖選答案，點了馬上知道對錯 */
const QUIZ: { o: number; h: number; l: number; c: number; q: string; options: string[]; answer: number; why: string }[] = [
  { o: 100, h: 104, l: 99, c: 103, q: '這根 K 棒，收盤價比開盤價高還是低？', options: ['比較高', '比較低', '一樣'], answer: 0, why: '紅色代表收盤比開盤高。實體從開盤 100 到收盤 103。' },
  { o: 104, h: 110, l: 103, c: 103.5, q: '這根 K 棒最明顯的特徵是什麼？', options: ['很長的下影線', '很長的上影線', '沒有影線'], answer: 1, why: '價格曾經衝到 110，但收盤只剩 103.5，留下長長的上影線，代表高檔有賣壓。' },
  { o: 103, h: 104, l: 96, c: 102, q: '這根 K 棒告訴我們當天發生了什麼？', options: ['一路上漲', '曾經跌深，後來被拉回', '一路下跌到收盤'], answer: 1, why: '最低到過 96，收盤回到 102，長下影線代表低檔有買盤承接。' },
];

function CandleQuiz() {
  const [picked, setPicked] = useState<(number | null)[]>(QUIZ.map(() => null));
  const score = picked.filter((p, i) => p === QUIZ[i]!.answer).length;
  const doneAll = picked.every((p) => p !== null);
  return (
    <Frame title="考考你" hint={doneAll ? `答對 ${score}／${QUIZ.length} 題` : '點選你覺得對的答案'}>
      <ol className="grid gap-4 md:grid-cols-3">
        {QUIZ.map((item, i) => {
          const lo = Math.min(item.l, item.o, item.c) - 1;
          const hi = Math.max(item.h, item.o, item.c) + 1;
          const y = (v: number) => 10 + ((hi - v) / (hi - lo)) * 120;
          const p = picked[i];
          return (
            <li key={i} className="flex flex-col gap-2 rounded-lg border border-line-soft bg-paper/50 p-3">
              <svg viewBox="0 0 120 140" className="mx-auto block h-32 w-auto" role="img" aria-label={`開 ${item.o} 高 ${item.h} 低 ${item.l} 收 ${item.c}`}>
                <Candle o={item.o} h={item.h} l={item.l} c={item.c} x={60} w={30} y={y} />
              </svg>
              <p className="text-body-sm font-medium leading-6 text-ink">
                {i + 1}. {item.q}
              </p>
              <div className="flex flex-col gap-1.5">
                {item.options.map((opt, j) => {
                  const chosen = p === j;
                  const right = j === item.answer;
                  const cls = p === null ? 'border-line bg-surface hover:border-brand' : right ? 'border-brand bg-brand-soft font-medium text-brand' : chosen ? 'border-warn-line bg-warn-soft text-warn' : 'border-line-soft bg-surface text-ink-mute';
                  return (
                    <button
                      key={j}
                      disabled={p !== null}
                      onClick={() => setPicked((prev) => prev.map((v, k) => (k === i ? j : v)))}
                      className={`min-h-10 rounded-md border px-3 text-left text-body-sm transition-colors ${cls}`}
                    >
                      {p !== null && right ? '✓ ' : p !== null && chosen ? '✗ ' : ''}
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
        <button onClick={() => setPicked(QUIZ.map(() => null))} className="mt-3 text-body-sm text-brand hover:underline">
          再做一次
        </button>
      )}
    </Frame>
  );
}

/** 系統教學：網站的實際畫面（電腦看電腦版、手機看手機版的截圖，存在 public/guide/） */
const SHOTS: Record<string, { href: string; label: string }> = {
  home: { href: '/', label: '首頁' },
  stock: { href: '/stock/2330', label: '個股頁（報價）' },
  watch: { href: '/watchlist', label: '自選股' },
  tech: { href: '/stock/2330?tab=技術面', label: '個股頁（圖表・技術面）' },
  chips: { href: '/stock/2330?tab=籌碼面', label: '個股頁（籌碼面）' },
  company: { href: '/stock/2330?tab=公司概況', label: '個股頁（公司概況）' },
  taiex: { href: '/taiex', label: '台指頁' },
  macro: { href: '/macro', label: '總體經濟頁' },
  calendar: { href: '/calendar', label: '行事曆' },
  help: { href: '/help', label: '說明頁' },
  feedback: { href: '/feedback', label: '反應區' },
};
function Shot({ name }: { name: string }) {
  const s = SHOTS[name];
  if (!s) return null;
  return (
    <Frame title="網站實際畫面" hint={`${s.label}・截圖`}>
      <a href={s.href} className="block overflow-hidden rounded-lg border border-line shadow-sm transition-shadow hover:shadow-md">
        <picture>
          <source media="(max-width: 640px)" srcSet={`/guide/m-${name}.webp`} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/guide/d-${name}.webp`} alt={`${s.label}的畫面`} loading="lazy" className="block w-full" />
        </picture>
      </a>
      <p className="mt-2 text-caption text-ink-mute">截圖的數字是當時的資料，實際以網站上最新的為準。點圖可以直接打開這一頁。</p>
    </Frame>
  );
}
