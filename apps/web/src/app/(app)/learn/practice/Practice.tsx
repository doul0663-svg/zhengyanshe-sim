'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { fmtYmd } from '@/lib/format';
import { SIGNAL_STATS } from '@/lib/signal-stats';
import { candleKind, findSignals, HORIZON, kdSeries, maSeries, prevHL, rsiSeries, SIGNALS, type Bar, type CandleKind, type SignalDef } from '@/lib/signals';
import { loadDaily } from '../cases';
import { BRAND, DOWN, MiniChart, MUTE, UP, WARN, type MiniChartProps } from '../kit';

/**
 * 技術分析練習區。
 * 認圖題：在真實 K 線上找出黃金交叉、突破、K 線形狀（答案是確定的，練眼力）。
 * 判斷題：圖只畫到訊號出現那天，猜之後 10 天偏漲、偏跌或看不出來；揭曉真實走勢，
 *         並附上全市場統計（這個訊號出現後上漲的比例 vs 隨便挑一天），以及這個訊號常見的騙線。
 * 股票名稱與日期在作答前隱藏，避免靠記憶作答。
 */

// 出題用的股票：成交量大、大家熟悉的公司
const POOL: [string, string][] = [
  ['2330', '台積電'], ['2317', '鴻海'], ['2454', '聯發科'], ['2308', '台達電'], ['2382', '廣達'], ['2303', '聯電'], ['2881', '富邦金'], ['2882', '國泰金'],
  ['2891', '中信金'], ['2886', '兆豐金'], ['2412', '中華電'], ['1301', '台塑'], ['1303', '南亞'], ['2002', '中鋼'], ['2603', '長榮'], ['2609', '陽明'],
  ['2615', '萬海'], ['3711', '日月光投控'], ['2357', '華碩'], ['2379', '瑞昱'], ['3008', '大立光'], ['2345', '智邦'], ['3034', '聯詠'], ['6505', '台塑化'],
  ['1216', '統一'], ['2207', '和泰車'], ['2912', '統一超'], ['5880', '合庫金'], ['2884', '玉山金'], ['2892', '第一金'], ['3231', '緯創'], ['2376', '技嘉'],
  ['2356', '英業達'], ['4938', '和碩'], ['2327', '國巨'], ['3037', '欣興'], ['2408', '南亞科'], ['3443', '創意'], ['2395', '研華'], ['2301', '光寶科'],
];

const WIN = 60; // 作答時看到的 K 棒數
const MA5 = '#e8a317';
const MA20 = '#2f7fc1';
const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)]!;
const pct = (x: number) => `${x > 0 ? '+' : ''}${(x * 100).toFixed(1)}%`;
const LETTERS = ['A', 'B', 'C', 'D'];

type Stock = { code: string; name: string; dates: string[]; bars: Bar[] };

async function loadStock(): Promise<Stock> {
  const [code, name] = pick(POOL);
  const d = await loadDaily(code, 300);
  return { code, name, dates: d.dates, bars: d.bars.map((b, i) => ({ ...b, v: d.vol[i] ?? 0 })) };
}

/** 把整段資料切出 [s, e) 這一段，連同已經算好的輔助線 */
function chartFor(st: Stock, s: number, e: number, show: SignalDef['show'] | 'ma', extra: Partial<MiniChartProps> = {}): MiniChartProps {
  const b = st.bars.slice(s, e);
  const c = st.bars.map((x) => x.c);
  const props: MiniChartProps = { bars: b.map((x) => ({ o: x.o, h: x.h, l: x.l, c: x.c })), height: 210, ...extra };
  if (show === 'ma') {
    props.overlays = [
      { values: maSeries(c, 5).slice(s, e), color: MA5, label: '5 日線' },
      { values: maSeries(c, 20).slice(s, e), color: MA20, label: '20 日線' },
    ];
  }
  if (show === 'kd') {
    const { K, D } = kdSeries(st.bars);
    props.sub = { label: 'KD', lines: [{ values: K.slice(s, e), color: MA5, label: 'K' }, { values: D.slice(s, e), color: MA20, label: 'D' }], hlines: [20, 80], range: [0, 100] };
  }
  if (show === 'rsi') props.sub = { label: 'RSI', lines: [{ values: rsiSeries(c).slice(s, e), color: '#8e44ad', label: 'RSI' }], hlines: [30, 70], range: [0, 100] };
  if (show === 'vol') props.vol = st.bars.slice(s, e).map((x) => x.v);
  return props;
}

// ───────── 題目 ─────────
type Judge = { kind: 'judge'; st: Stock; sig: SignalDef; i: number };
type Spot = { kind: 'spot'; st: Stock; what: 'gc' | 'breakout'; s: number; e: number; opts: number[]; ans: number };
type Shape = { kind: 'shape'; st: Stock; s: number; e: number; i: number; ans: CandleKind; opts: CandleKind[] };
type Q = Judge | Spot | Shape;

async function makeJudge(): Promise<Judge> {
  for (let t = 0; t < 8; t++) {
    const st = await loadStock();
    const sig = pick(SIGNALS);
    const at = findSignals(st.bars)[sig.id].filter((i) => i >= WIN && i + HORIZON < st.bars.length);
    if (at.length) return { kind: 'judge', st, sig, i: pick(at) };
  }
  throw new Error('暫時找不到題目，請再按一次');
}

async function makeSpot(): Promise<Spot> {
  for (let t = 0; t < 8; t++) {
    const st = await loadStock();
    const what = Math.random() < 0.5 ? 'gc' : 'breakout';
    const sig = findSignals(st.bars);
    const hits = sig[what].filter((i) => i >= WIN);
    if (!hits.length) continue;
    const i = pick(hits);
    const off = 12 + Math.floor(Math.random() * 34); // 答案在窗格中的位置
    const s = Math.max(30, Math.min(i - off, st.bars.length - WIN));
    const e = s + WIN;
    // 干擾選項：離所有正確答案至少 4 天，而且不是正確答案
    const bad = new Set<number>();
    for (const k of [...sig.gc, ...sig.dc, ...sig.breakout]) for (let d = -3; d <= 3; d++) bad.add(k + d);
    const pool: number[] = [];
    for (let k = s + 3; k < e - 2; k++) if (!bad.has(k) && Math.abs(k - i) > 3) pool.push(k);
    if (pool.length < 3) continue;
    const others: number[] = [];
    while (others.length < 3) {
      const k = pick(pool);
      if (others.every((o) => Math.abs(o - k) > 3)) others.push(k);
      if (others.length < 3 && pool.every((p) => others.some((o) => Math.abs(o - p) <= 3))) break;
    }
    if (others.length < 3) continue;
    const opts = [i, ...others].sort((a, b) => a - b);
    return { kind: 'spot', st, what, s, e, opts, ans: i };
  }
  throw new Error('暫時找不到題目，請再按一次');
}

async function makeShape(): Promise<Shape> {
  const all: CandleKind[] = ['長紅 K', '長黑 K', '長下影線', '十字線'];
  for (let t = 0; t < 8; t++) {
    const st = await loadStock();
    const want = pick(all);
    const hits: number[] = [];
    for (let k = 40; k < st.bars.length - 5; k++) if (candleKind(st.bars[k]!, st.bars[k - 1]!.c) === want) hits.push(k);
    if (!hits.length) continue;
    const i = pick(hits);
    const s = i - 20;
    const e = Math.min(st.bars.length, i + 6);
    return { kind: 'shape', st, s, e, i, ans: want, opts: all };
  }
  throw new Error('暫時找不到題目，請再按一次');
}

// ───────── 成績（只存在這台裝置） ─────────
type Score = { spotOk: number; spotN: number; guessOk: number; guessN: number; unsure: number };
const KEY = 'zys-practice-score';
const empty: Score = { spotOk: 0, spotN: 0, guessOk: 0, guessN: 0, unsure: 0 };
function readScore(): Score {
  try {
    return { ...empty, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return empty;
  }
}

export function Practice() {
  const [mode, setMode] = useState<'spot' | 'judge'>('spot');
  const [q, setQ] = useState<Q | null>(null);
  const [err, setErr] = useState('');
  const [answer, setAnswer] = useState<string | null>(null);
  const [score, setScore] = useState<Score>(empty);
  useEffect(() => setScore(readScore()), []);

  const next = useCallback(async (m: 'spot' | 'judge') => {
    setQ(null);
    setErr('');
    setAnswer(null);
    try {
      setQ(m === 'judge' ? await makeJudge() : Math.random() < 0.55 ? await makeSpot() : await makeShape());
    } catch (e) {
      setErr(e instanceof Error ? e.message : '讀取資料失敗，請再按一次');
    }
  }, []);
  useEffect(() => {
    void next(mode);
  }, [mode, next]);

  const record = (patch: (s: Score) => Score) => {
    const s = patch(readScore());
    setScore(s);
    try {
      localStorage.setItem(KEY, JSON.stringify(s));
    } catch {
      /* 存不了也不影響作答 */
    }
  };

  const answerSpot = (a: string, ok: boolean) => {
    if (answer) return;
    setAnswer(a);
    record((s) => ({ ...s, spotN: s.spotN + 1, spotOk: s.spotOk + (ok ? 1 : 0) }));
  };
  const answerJudge = (a: 'up' | 'down' | 'unsure', ret: number) => {
    if (answer) return;
    setAnswer(a);
    record((s) => (a === 'unsure' ? { ...s, unsure: s.unsure + 1 } : { ...s, guessN: s.guessN + 1, guessOk: s.guessOk + ((a === 'up') === ret > 0 ? 1 : 0) }));
  };

  const base = SIGNAL_STATS.base;

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <p className="text-body-sm">
          <Link href="/learn" className="text-brand hover:underline">
            ← 回學習
          </Link>
        </p>
        <h1 className="text-h1">技術分析練習</h1>
        <p className="max-w-[52rem] text-pretty text-body text-ink-soft">題目都是真實股票的歷史 K 線，作答前不顯示名稱和日期。多看幾題，遇到沒看過的圖也能舉一反三。</p>
      </header>

      <div className="alert-warn max-w-[52rem] !py-3">
        <p className="font-bold text-warn">先說結論：單一訊號幾乎沒有預測力</p>
        <p className="mt-1 text-body-sm leading-7">
          我們用 {SIGNAL_STATS.stocks} 檔股票、{fmtYmd(SIGNAL_STATS.from)}～{fmtYmd(SIGNAL_STATS.to)} 的真實資料統計：隨便挑一天買，{HORIZON} 天後上漲的比例是 {base.up}%；出現黃金交叉後買，是{' '}
          {SIGNAL_STATS.signals.gc.up}%。很多人拿這些訊號當成「進場理由」，其中不少是騙線。練習的目的是看懂圖、知道訊號常怎麼騙人，不是背「看到什麼就買」。
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2" role="tablist" aria-label="題型">
          {(
            [
              ['spot', '認圖題'],
              ['judge', '判斷題'],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={`min-h-11 rounded-full border px-5 font-medium transition-colors ${mode === m ? 'border-brand bg-brand text-white' : 'border-line text-ink-soft hover:border-brand hover:text-brand'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="num text-body-sm text-ink-mute">
          {mode === 'spot'
            ? `認圖題答對 ${score.spotOk}／${score.spotN}`
            : `判斷題猜中 ${score.guessOk}／${score.guessN}${score.guessN ? `（${Math.round((score.guessOk / score.guessN) * 100)}%）` : ''}・選「看不出來」${score.unsure} 次`}
        </p>
      </div>

      <section className="card p-4 sm:p-6" aria-live="polite">
        {err ? (
          <div className="space-y-3 py-6 text-center">
            <p className="text-body text-ink-soft">{err}</p>
            <button type="button" className="btn-primary" onClick={() => void next(mode)}>
              再試一次
            </button>
          </div>
        ) : !q ? (
          <div className="skeleton h-72 rounded-lg" role="status" aria-label="出題中" />
        ) : q.kind === 'judge' ? (
          <JudgeView q={q} answer={answer} onAnswer={answerJudge} />
        ) : q.kind === 'spot' ? (
          <SpotView q={q} answer={answer} onAnswer={answerSpot} />
        ) : (
          <ShapeView q={q} answer={answer} onAnswer={answerSpot} />
        )}
        {q && answer && (
          <div className="mt-5 flex justify-end">
            <button type="button" className="btn-primary" onClick={() => void next(mode)}>
              下一題 →
            </button>
          </div>
        )}
      </section>

      <p className="text-caption leading-5 text-ink-mute">
        統計方式：{SIGNAL_STATS.stocks} 檔平均成交量 500 張以上的上市櫃股票，比較訊號當天收盤價與 {HORIZON} 個交易日後的收盤價。資料期間只有約一年，換一段時間結果可能不同；不構成投資建議。
      </p>
    </div>
  );
}

// ───────── 各題型畫面 ─────────
function Choices({ items, answer, correct, onPick }: { items: { id: string; label: string }[]; answer: string | null; correct?: string; onPick: (id: string) => void }) {
  return (
    <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
      {items.map((it) => {
        const chosen = answer === it.id;
        const right = answer && correct === it.id;
        const wrong = chosen && correct !== undefined && correct !== it.id;
        return (
          <button
            key={it.id}
            type="button"
            disabled={!!answer}
            onClick={() => onPick(it.id)}
            className={`min-h-11 rounded-lg border px-4 font-medium transition-colors sm:min-w-[7rem] ${
              right ? 'border-brand bg-brand text-white' : wrong ? 'border-warn bg-warn/10 text-warn' : chosen ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-surface text-ink hover:border-brand hover:text-brand disabled:hover:border-line disabled:hover:text-ink'
            }`}
          >
            {it.label}
            {right && ' ✓'}
            {wrong && ' ✗'}
          </button>
        );
      })}
    </div>
  );
}

function Reveal({ st, s, e }: { st: Stock; s: number; e: number }) {
  return (
    <p className="mt-2 text-body-sm text-ink-mute">
      這張圖是 <b className="text-ink">{st.name}（{st.code}）</b>，{fmtYmd(st.dates[s]!)}～{fmtYmd(st.dates[e - 1]!)}。
    </p>
  );
}

function SpotView({ q, answer, onAnswer }: { q: Spot; answer: string | null; onAnswer: (a: string, ok: boolean) => void }) {
  const { st, s, e, opts, ans, what } = q;
  const marks = opts.map((k, n) => ({ i: k - s, v: st.bars[k]!.h, text: LETTERS[n]!, color: answer && k === ans ? UP : BRAND }));
  const extra: Partial<MiniChartProps> = { marks };
  if (answer && what === 'breakout') {
    const { hi } = prevHL(st.bars, ans);
    extra.hlines = [{ v: hi, color: WARN, label: '前 20 天最高價', dash: true }];
    extra.zones = [{ i1: Math.max(0, ans - 20 - s), i2: ans - 1 - s, color: WARN }];
  }
  const props = chartFor(st, s, e, what === 'gc' ? 'ma' : 'hl', extra);
  const correct = LETTERS[opts.indexOf(ans)]!;
  return (
    <div>
      <p className="text-caption font-bold tracking-wide text-brand">認圖題</p>
      <h2 className="mt-1 text-h2 text-ink">{what === 'gc' ? '哪一天 5 日線由下往上穿過 20 日線（黃金交叉）？' : '哪一天收盤價突破了前 20 天的最高價？'}</h2>
      {what === 'gc' && <MaLegend />}
      <div className="mt-3">
        <MiniChart {...props} />
      </div>
      <Choices items={LETTERS.map((l) => ({ id: l, label: `${l} 這天` }))} answer={answer} correct={answer ? correct : undefined} onPick={(id) => onAnswer(id, id === correct)} />
      {answer && (
        <div className="mt-4 rounded-lg bg-sunken px-4 py-3 text-body leading-7 text-ink">
          <p className="font-bold">{answer === correct ? '答對了！' : `答案是 ${correct}。`}</p>
          <p className="mt-1 text-body-sm leading-6 text-ink-soft">
            {what === 'gc'
              ? `${correct} 那天，橘色的 5 日線從藍色的 20 日線下方穿到上方。看交叉時要看「前一天在下、當天在上」，兩條線糾纏在一起的盤整區最容易看錯。`
              : `${correct} 那天的收盤價，高過前 20 天（黃色區域）裡的最高價（虛線）。要看「收盤」站上，盤中碰到又縮回去的不算。`}
          </p>
          <Reveal st={st} s={s} e={e} />
        </div>
      )}
    </div>
  );
}

const SHAPE_TIP: Record<CandleKind, string> = {
  '長紅 K': '開低收高、實體很長，買方整天占上風。',
  '長黑 K': '開高收低、實體很長，賣方整天占上風。',
  長下影線: '盤中一度跌很深，收盤前又被買回來，代表下方有人承接。',
  十字線: '開盤價和收盤價幾乎一樣，上下都有影線，多空拉鋸、方向未定。',
};

function ShapeView({ q, answer, onAnswer }: { q: Shape; answer: string | null; onAnswer: (a: string, ok: boolean) => void }) {
  const { st, s, e, i, ans, opts } = q;
  const props = chartFor(st, s, e, 'hl', {
    zones: [{ i1: i - s, i2: i - s, color: BRAND }],
    marks: [{ i: i - s, v: st.bars[i]!.h, text: '這一根', color: BRAND }],
  });
  return (
    <div>
      <p className="text-caption font-bold tracking-wide text-brand">認圖題</p>
      <h2 className="mt-1 text-h2 text-ink">標示的這一根 K 線，屬於哪一種？</h2>
      <div className="mt-3">
        <MiniChart {...props} />
      </div>
      <Choices items={opts.map((o) => ({ id: o, label: o }))} answer={answer} correct={answer ? ans : undefined} onPick={(id) => onAnswer(id, id === ans)} />
      {answer && (
        <div className="mt-4 rounded-lg bg-sunken px-4 py-3 text-body leading-7 text-ink">
          <p className="font-bold">{answer === ans ? '答對了！' : `答案是「${ans}」。`}</p>
          <p className="mt-1 text-body-sm leading-6 text-ink-soft">
            {ans}：{SHAPE_TIP[ans]}單看一根 K 線意義不大，要搭配它出現的位置（漲了一大段之後，還是跌了一大段之後）。
          </p>
          <Reveal st={st} s={s} e={e} />
        </div>
      )}
    </div>
  );
}

function MaLegend() {
  return (
    <p className="mt-1 flex gap-4 text-caption text-ink-soft">
      <span className="inline-flex items-center gap-1.5">
        <span className="h-0.5 w-4 rounded" style={{ background: MA5 }} />5 日線
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-0.5 w-4 rounded" style={{ background: MA20 }} />
        20 日線
      </span>
    </p>
  );
}

function JudgeView({ q, answer, onAnswer }: { q: Judge; answer: string | null; onAnswer: (a: 'up' | 'down' | 'unsure', ret: number) => void }) {
  const { st, sig, i } = q;
  const s = i - WIN + 1;
  const e = answer ? i + HORIZON + 1 : i + 1;
  const ret = st.bars[i + HORIZON]!.c / st.bars[i]!.c - 1;
  const sigZone = { i1: i - s, i2: i - s, color: BRAND, label: answer ? undefined : '訊號日' };
  const extra: Partial<MiniChartProps> = { zones: [sigZone] };
  if (sig.show === 'hl') {
    const { hi, lo } = prevHL(st.bars, i);
    extra.hlines = [sig.bullish ? { v: hi, color: WARN, label: '前 20 天最高價', dash: true } : { v: lo, color: WARN, label: '前 20 天最低價', dash: true }];
  }
  if (answer) extra.zones = [sigZone, { i1: i - s + 1, i2: i - s + HORIZON, color: MUTE, label: `之後 ${HORIZON} 天` }];
  const props = chartFor(st, s, e, sig.show, extra);
  const stat = SIGNAL_STATS.signals[sig.id];
  const base = SIGNAL_STATS.base;
  const failed = sig.bullish ? ret <= 0 : ret > 0;
  const edge = stat.up - base.up;
  return (
    <div>
      <p className="text-caption font-bold tracking-wide text-brand">判斷題</p>
      <h2 className="mt-1 text-pretty text-h2 text-ink">藍色那天出現「{sig.name}」。之後 {HORIZON} 個交易日，你覺得？</h2>
      <p className="mt-1 text-body-sm leading-6 text-ink-soft">{sig.what}</p>
      {sig.show === 'ma' && <MaLegend />}
      <div className="mt-3">
        <MiniChart {...props} />
      </div>
      <Choices
        items={[
          { id: 'up', label: '偏漲' },
          { id: 'down', label: '偏跌' },
          { id: 'unsure', label: '看不出來' },
        ]}
        answer={answer}
        correct={answer && answer !== 'unsure' ? (ret > 0 ? 'up' : 'down') : undefined}
        onPick={(id) => onAnswer(id as 'up' | 'down' | 'unsure', ret)}
      />
      {answer && (
        <div className="mt-4 space-y-3">
          <div className="rounded-lg bg-sunken px-4 py-3">
            <p className="text-body text-ink">
              實際結果：{HORIZON} 天後收盤
              <b className="num ml-1.5 text-lg" style={{ color: ret > 0 ? UP : ret < 0 ? DOWN : undefined }}>
                {pct(ret)}
              </b>
              {answer === 'unsure' ? '。選「看不出來」是很誠實的答案，單一訊號本來就常常看不出來。' : (answer === 'up') === ret > 0 ? '，你猜中了。' : '，這次沒猜中。'}
            </p>
            <Reveal st={st} s={s} e={i + HORIZON + 1} />
          </div>

          <div className="rounded-lg border border-line px-4 py-3">
            <p className="font-bold text-ink">全市場統計</p>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <div>
                <p className="text-caption text-ink-mute">出現這個訊號後</p>
                <p className="num text-xl font-bold text-ink">{stat.up}%</p>
                <p className="text-caption text-ink-mute">上漲（共 {stat.n.toLocaleString()} 次）</p>
              </div>
              <div>
                <p className="text-caption text-ink-mute">隨便挑一天</p>
                <p className="num text-xl font-bold text-ink">{base.up}%</p>
                <p className="text-caption text-ink-mute">上漲</p>
              </div>
            </div>
            <p className="mt-2 text-body-sm leading-6 text-ink-soft">
              {Math.abs(edge) < 3
                ? `兩者只差 ${Math.abs(edge).toFixed(1)} 個百分點，單看這個訊號，跟隨便挑一天差不多。`
                : edge > 0
                  ? `比隨便挑一天多 ${edge.toFixed(1)} 個百分點，有一點點優勢，但還是有很多次會失敗。`
                  : `反而比隨便挑一天少 ${(-edge).toFixed(1)} 個百分點，代表這段期間這個訊號常常是騙線。`}
            </p>
          </div>

          <div className={failed ? 'alert-warn !py-3' : 'rounded-lg border border-line px-4 py-3'}>
            <p className={`font-bold ${failed ? 'text-warn' : 'text-ink'}`}>{failed ? '這次是騙線' : '這次有效，但要小心這種騙線'}</p>
            <p className="mt-1 text-body-sm leading-7">{sig.trap}</p>
          </div>
        </div>
      )}
    </div>
  );
}
