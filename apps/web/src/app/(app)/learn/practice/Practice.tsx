"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { ChartPattern } from "@zys/shared";
import { fmtYmd } from "@/lib/format";
import { SIGNAL_STATS } from "@/lib/signal-stats";
import {
  bollSeries,
  candleKind,
  findSignals,
  HORIZON,
  kdSeries,
  macdSeries,
  maSeries,
  prevHL,
  rsiSeries,
  SIGNALS,
  TOPICS,
  type Bar,
  type CandleKind,
  type Found,
  type Show,
  type SignalDef,
  type Topic,
} from "@/lib/signals";
import { loadDaily } from "../cases";
import {
  BRAND,
  DOWN,
  MiniChart,
  MUTE,
  UP,
  WARN,
  type MiniChartProps,
} from "../kit";

/**
 * 技術分析練習區。
 * 認圖題：在真實 K 線上找出某個訊號出現在哪一天、認 K 線形狀、認價格形態（答案是確定的，練眼力）。
 * 判斷題：圖只畫到訊號出現那天，猜之後 10 天偏漲、偏跌或看不出來；揭曉真實走勢，
 *         並附上全市場統計（這個訊號出現後上漲的比例 vs 隨便挑一天），以及這個訊號常見的騙線。
 * 訊號涵蓋課程「技術面」「型態學」教過的內容，可以用「主題」只練其中一類。
 * 股票名稱與日期在作答前隱藏，避免靠記憶作答。
 */

// 出題用的股票：成交量大、大家熟悉的公司
const POOL: [string, string][] = [
  ["2330", "台積電"],
  ["2317", "鴻海"],
  ["2454", "聯發科"],
  ["2308", "台達電"],
  ["2382", "廣達"],
  ["2303", "聯電"],
  ["2881", "富邦金"],
  ["2882", "國泰金"],
  ["2891", "中信金"],
  ["2886", "兆豐金"],
  ["2412", "中華電"],
  ["1301", "台塑"],
  ["1303", "南亞"],
  ["2002", "中鋼"],
  ["2603", "長榮"],
  ["2609", "陽明"],
  ["2615", "萬海"],
  ["3711", "日月光投控"],
  ["2357", "華碩"],
  ["2379", "瑞昱"],
  ["3008", "大立光"],
  ["2345", "智邦"],
  ["3034", "聯詠"],
  ["6505", "台塑化"],
  ["1216", "統一"],
  ["2207", "和泰車"],
  ["2912", "統一超"],
  ["5880", "合庫金"],
  ["2884", "玉山金"],
  ["2892", "第一金"],
  ["3231", "緯創"],
  ["2376", "技嘉"],
  ["2356", "英業達"],
  ["4938", "和碩"],
  ["2327", "國巨"],
  ["3037", "欣興"],
  ["2408", "南亞科"],
  ["3443", "創意"],
  ["2395", "研華"],
  ["2301", "光寶科"],
];

const WIN = 60; // 作答時看到的 K 棒數
const MA5 = "#e8a317";
const MA10 = "#8e44ad";
const MA20 = "#2f7fc1";
const MA60 = "#7f8c8d";
const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)]!;
const pct = (x: number) => `${x > 0 ? "+" : ""}${(x * 100).toFixed(1)}%`;
const LETTERS = ["A", "B", "C", "D"];
type TopicSel = Topic | "全部";

type Stock = { code: string; name: string; dates: string[]; bars: Bar[] };

async function loadStock(): Promise<Stock> {
  const [code, name] = pick(POOL);
  const d = await loadDaily(code, 300);
  return {
    code,
    name,
    dates: d.dates,
    bars: d.bars.map((b, i) => ({ ...b, v: d.vol[i] ?? 0 })),
  };
}

// 同一檔股票的訊號只算一次
const foundCache = new WeakMap<Stock, Found>();
function found(st: Stock): Found {
  let f = foundCache.get(st);
  if (!f) {
    f = findSignals(st.bars);
    foundCache.set(st, f);
  }
  return f;
}

/** 把整段資料切出 [s, e) 這一段，連同已經算好的輔助線 */
function chartFor(
  st: Stock,
  s: number,
  e: number,
  show: Show,
  extra: Partial<MiniChartProps> = {},
): MiniChartProps {
  const b = st.bars.slice(s, e);
  const c = st.bars.map((x) => x.c);
  const props: MiniChartProps = {
    bars: b.map((x) => ({ o: x.o, h: x.h, l: x.l, c: x.c })),
    height: 210,
    ...extra,
  };
  const cut = (v: (number | null)[]) => v.slice(s, e);
  if (show === "ma") {
    props.overlays = [
      { values: cut(maSeries(c, 5)), color: MA5 },
      { values: cut(maSeries(c, 20)), color: MA20 },
    ];
  }
  if (show === "ma4") {
    props.overlays = [
      { values: cut(maSeries(c, 5)), color: MA5 },
      { values: cut(maSeries(c, 10)), color: MA10 },
      { values: cut(maSeries(c, 20)), color: MA20 },
      { values: cut(maSeries(c, 60)), color: MA60 },
    ];
  }
  if (show === "boll") {
    const bb = bollSeries(c);
    props.overlays = [
      { values: cut(bb.upper), color: MA10 },
      { values: cut(bb.mid), color: MA20, dash: true },
      { values: cut(bb.lower), color: MA10 },
    ];
  }
  if (show === "kd") {
    const { K, D } = kdSeries(st.bars);
    props.sub = {
      label: "KD",
      lines: [
        { values: K.slice(s, e), color: MA5 },
        { values: D.slice(s, e), color: MA20 },
      ],
      hlines: [25, 75],
      range: [0, 100],
    };
  }
  if (show === "rsi")
    props.sub = {
      label: "RSI",
      lines: [{ values: cut(rsiSeries(c)), color: MA10 }],
      hlines: [30, 70],
      range: [0, 100],
    };
  if (show === "macd") {
    const m = macdSeries(c);
    props.sub = {
      label: "MACD",
      bars: cut(m.hist),
      lines: [
        { values: cut(m.dif), color: MA5 },
        { values: cut(m.dea), color: MA20 },
      ],
      hlines: [0],
    };
  }
  // 成交量每一題都畫：很多訊號的真假要看量有沒有放大（騙線提醒也常提到量）
  props.vol = st.bars.slice(s, e).map((x) => x.v);
  return props;
}

/** 價格形態的頸線、邊線與轉折點，轉成圖表用的線段與標記 */
function cpDraw(
  p: ChartPattern,
  s: number,
  labels: boolean,
): Partial<MiniChartProps> {
  return {
    segs: p.lines.map((l) => ({
      i1: l.from.index - s,
      v1: l.from.price,
      i2: l.to.index - s,
      v2: l.to.price,
      color: WARN,
      dash: true,
      width: 1.5,
    })),
    marks: labels
      ? p.points.map((pt) => ({
          i: pt.index - s,
          v: pt.price,
          text: pt.label,
          color: WARN,
          below: pt.type === "low",
        }))
      : [],
  };
}

// ───────── 題目 ─────────
type Judge = {
  kind: "judge";
  st: Stock;
  sig: SignalDef;
  i: number;
  s: number;
  cp?: ChartPattern;
};
type Spot = {
  kind: "spot";
  st: Stock;
  sig: SignalDef;
  s: number;
  e: number;
  opts: number[];
  ans: number;
};
type Shape = {
  kind: "shape";
  st: Stock;
  s: number;
  e: number;
  i: number;
  ans: CandleKind;
  opts: CandleKind[];
};
type CpLabel = "W 底" | "M 頭" | "頭肩底" | "頭肩頂" | "三角收斂";
type CpQ = {
  kind: "cp";
  st: Stock;
  p: ChartPattern;
  s: number;
  e: number;
  ans: CpLabel;
  opts: CpLabel[];
};
type Q = Judge | Spot | Shape | CpQ;

const inTopic = (t: TopicSel) =>
  SIGNALS.filter((x) => t === "全部" || x.topic === t);

async function makeJudge(topic: TopicSel): Promise<Judge> {
  const cands = inTopic(topic);
  for (let t = 0; t < 10; t++) {
    const st = await loadStock();
    const f = found(st);
    const n = st.bars.length;
    // 每個訊號可以出題的日子：之後要有 10 天可以揭曉；價格形態的整個形態要放得進圖裡
    const ok = (sig: SignalDef) =>
      f.hits[sig.id].filter((i) => {
        if (i + HORIZON >= n) return false;
        if (sig.show !== "cp") return i >= WIN;
        const p = f.cp.get(i);
        return !!p && p.startIndex >= 5 && i - p.startIndex < 120;
      });
    const avail = cands.filter((sig) => ok(sig).length);
    if (!avail.length) continue;
    const sig = pick(avail);
    const i = pick(ok(sig));
    const cp = sig.show === "cp" ? f.cp.get(i) : undefined;
    const s = Math.max(
      0,
      Math.min(i - WIN + 1, cp ? cp.startIndex - 5 : Infinity),
    );
    return { kind: "judge", st, sig, i, s, cp };
  }
  throw new Error("暫時找不到這個主題的題目，請再按一次");
}

async function makeSpot(topic: TopicSel): Promise<Spot> {
  const cands = inTopic(topic).filter((x) => x.show !== "cp");
  for (let t = 0; t < 10; t++) {
    const st = await loadStock();
    const f = found(st);
    const avail = cands.filter((x) => f.hits[x.id].some((i) => i >= WIN));
    if (!avail.length) continue;
    const sig = pick(avail);
    const hits = f.hits[sig.id];
    const i = pick(hits.filter((k) => k >= WIN));
    const off = 12 + Math.floor(Math.random() * 34); // 答案在窗格中的位置
    const s = Math.max(30, Math.min(i - off, st.bars.length - WIN));
    const e = s + WIN;
    // 干擾選項：離同一種訊號至少 4 天，而且不是正確答案
    const bad = new Set<number>();
    for (const k of hits) for (let d = -3; d <= 3; d++) bad.add(k + d);
    const pool: number[] = [];
    for (let k = s + 3; k < e - 2; k++)
      if (!bad.has(k) && Math.abs(k - i) > 3) pool.push(k);
    if (pool.length < 3) continue;
    const others: number[] = [];
    for (let guard = 0; others.length < 3 && guard < 200; guard++) {
      const k = pick(pool);
      if (others.every((o) => Math.abs(o - k) > 3)) others.push(k);
    }
    if (others.length < 3) continue;
    const opts = [i, ...others].sort((a, b) => a - b);
    return { kind: "spot", st, sig, s, e, opts, ans: i };
  }
  throw new Error("暫時找不到這個主題的題目，請再按一次");
}

async function makeShape(): Promise<Shape> {
  const all: CandleKind[] = [
    "長紅 K",
    "長黑 K",
    "長下影線",
    "長上影線",
    "十字線",
  ];
  for (let t = 0; t < 8; t++) {
    const st = await loadStock();
    const want = pick(all);
    const hits: number[] = [];
    for (let k = 40; k < st.bars.length - 5; k++)
      if (candleKind(st.bars[k]!, st.bars[k - 1]!.c) === want) hits.push(k);
    if (!hits.length) continue;
    const i = pick(hits);
    const s = i - 20;
    const e = Math.min(st.bars.length, i + 6);
    return { kind: "shape", st, s, e, i, ans: want, opts: all };
  }
  throw new Error("暫時找不到題目，請再按一次");
}

const CP_LABEL: Record<ChartPattern["key"], CpLabel> = {
  double_bottom: "W 底",
  double_top: "M 頭",
  hs_bottom: "頭肩底",
  hs_top: "頭肩頂",
  tri_sym: "三角收斂",
  tri_asc: "三角收斂",
  tri_desc: "三角收斂",
};
const CP_TIP: Record<CpLabel, string> = {
  "W 底": "兩個差不多高的低點，中間反彈的高點就是頸線；收盤漲過頸線才算完成。",
  "M 頭": "兩個差不多高的高點，中間回檔的低點就是頸線；收盤跌破頸線才算完成。",
  頭肩底:
    "三個低點，中間最低（頭）、兩邊較高（肩），連接兩次反彈高點就是頸線。",
  頭肩頂:
    "三個高點，中間最高（頭）、兩邊較低（肩），連接兩次回檔低點就是頸線。",
  三角收斂:
    "高點一次比一次低、低點一次比一次高（或其中一邊是水平線），兩條邊線越收越近。",
};

async function makeCp(): Promise<CpQ> {
  for (let t = 0; t < 10; t++) {
    const st = await loadStock();
    const ps = [...found(st).cp.values()].filter(
      (p) => p.startIndex >= 8 && p.breakoutIndex! - p.startIndex < 110,
    );
    if (!ps.length) continue;
    const p = pick(ps);
    const ans = CP_LABEL[p.key];
    const e = Math.min(st.bars.length, p.breakoutIndex! + 4);
    const s = Math.max(0, Math.min(p.startIndex - 8, e - 40));
    const others = (
      ["W 底", "M 頭", "頭肩底", "頭肩頂", "三角收斂"] as CpLabel[]
    )
      .filter((x) => x !== ans)
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);
    return {
      kind: "cp",
      st,
      p,
      s,
      e,
      ans,
      opts: [ans, ...others].sort(() => Math.random() - 0.5),
    };
  }
  throw new Error("暫時找不到題目，請再按一次");
}

/** 認圖題：依主題決定出哪一種 */
function makeRecognize(topic: TopicSel): Promise<Q> {
  const r = Math.random();
  if (topic === "價格形態") return makeCp();
  if (topic === "K 線型態") return r < 0.5 ? makeShape() : makeSpot(topic);
  if (topic === "全部")
    return r < 0.6 ? makeSpot(topic) : r < 0.8 ? makeShape() : makeCp();
  return makeSpot(topic);
}

// ───────── 成績（只存在這台裝置） ─────────
type Score = {
  spotOk: number;
  spotN: number;
  guessOk: number;
  guessN: number;
  unsure: number;
};
const KEY = "zys-practice-score";
const empty: Score = { spotOk: 0, spotN: 0, guessOk: 0, guessN: 0, unsure: 0 };
function readScore(): Score {
  try {
    return { ...empty, ...JSON.parse(localStorage.getItem(KEY) || "{}") };
  } catch {
    return empty;
  }
}

export function Practice() {
  const [mode, setMode] = useState<"spot" | "judge">("spot");
  const [topic, setTopic] = useState<TopicSel>("全部");
  const [q, setQ] = useState<Q | null>(null);
  const [err, setErr] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [score, setScore] = useState<Score>(empty);
  useEffect(() => setScore(readScore()), []);

  const next = useCallback(async (m: "spot" | "judge", t: TopicSel) => {
    setQ(null);
    setErr("");
    setAnswer(null);
    try {
      setQ(m === "judge" ? await makeJudge(t) : await makeRecognize(t));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "讀取資料失敗，請再按一次");
    }
  }, []);
  useEffect(() => {
    void next(mode, topic);
  }, [mode, topic, next]);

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
    record((s) => ({
      ...s,
      spotN: s.spotN + 1,
      spotOk: s.spotOk + (ok ? 1 : 0),
    }));
  };
  const answerJudge = (a: "up" | "down" | "unsure", ret: number) => {
    if (answer) return;
    setAnswer(a);
    record((s) =>
      a === "unsure"
        ? { ...s, unsure: s.unsure + 1 }
        : {
            ...s,
            guessN: s.guessN + 1,
            guessOk: s.guessOk + ((a === "up") === ret > 0 ? 1 : 0),
          },
    );
  };

  const base = SIGNAL_STATS.base;
  const chip = (on: boolean) =>
    `min-h-9 shrink-0 rounded-full border px-3.5 text-body-sm transition-colors ${on ? "border-brand bg-brand-soft font-bold text-brand" : "border-line text-ink-soft hover:border-brand hover:text-brand"}`;

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <p className="text-body-sm">
          <Link href="/learn" className="text-brand hover:underline">
            ← 回學習
          </Link>
        </p>
        <h1 className="text-h1">技術分析練習</h1>
        <p className="max-w-[52rem] text-pretty text-body text-ink-soft">
          題目都是真實股票的歷史 K 線，作答前不顯示名稱和日期。涵蓋課程教過的{" "}
          {SIGNALS.length} 種技術訊號，可以選主題專門練。
        </p>
      </header>

      <div className="alert-warn max-w-[52rem] !py-3">
        <p className="font-bold text-warn">先說結論：單一訊號幾乎沒有預測力</p>
        <p className="mt-1 text-body-sm leading-7">
          我們用 {SIGNAL_STATS.stocks} 檔股票、{fmtYmd(SIGNAL_STATS.from)}～
          {fmtYmd(SIGNAL_STATS.to)} 的真實資料統計：隨便挑一天買，{HORIZON}{" "}
          天後上漲的比例是 {base.up}%；出現黃金交叉後買，是{" "}
          {SIGNAL_STATS.signals.gc.up}
          %。很多人拿這些訊號當成「進場理由」，其中不少是騙線。練習的目的是看懂圖、知道訊號常怎麼騙人，不是背「看到什麼就買」。
        </p>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2" role="tablist" aria-label="題型">
            {(
              [
                ["spot", "認圖題"],
                ["judge", "判斷題"],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                onClick={() => setMode(m)}
                className={`min-h-11 rounded-full border px-5 font-medium transition-colors ${mode === m ? "border-brand bg-brand text-white" : "border-line text-ink-soft hover:border-brand hover:text-brand"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="num text-body-sm text-ink-mute">
            {mode === "spot"
              ? `認圖題答對 ${score.spotOk}／${score.spotN}`
              : `判斷題猜中 ${score.guessOk}／${score.guessN}${score.guessN ? `（${Math.round((score.guessOk / score.guessN) * 100)}%）` : ""}・選「看不出來」${score.unsure} 次`}
          </p>
        </div>
        <div
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0"
          role="group"
          aria-label="主題"
        >
          <span className="flex shrink-0 items-center text-body-sm text-ink-mute">
            主題
          </span>
          {(["全部", ...TOPICS] as TopicSel[]).map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={topic === t}
              onClick={() => setTopic(t)}
              className={chip(topic === t)}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <section className="card p-4 sm:p-6" aria-live="polite">
        {err ? (
          <div className="space-y-3 py-6 text-center">
            <p className="text-body text-ink-soft">{err}</p>
            <button
              type="button"
              className="btn-primary"
              onClick={() => void next(mode, topic)}
            >
              再試一次
            </button>
          </div>
        ) : !q ? (
          <div
            className="skeleton h-72 rounded-lg"
            role="status"
            aria-label="出題中"
          />
        ) : q.kind === "judge" ? (
          <JudgeView q={q} answer={answer} onAnswer={answerJudge} />
        ) : q.kind === "spot" ? (
          <SpotView q={q} answer={answer} onAnswer={answerSpot} />
        ) : q.kind === "cp" ? (
          <CpView q={q} answer={answer} onAnswer={answerSpot} />
        ) : (
          <ShapeView q={q} answer={answer} onAnswer={answerSpot} />
        )}
        {q && answer && (
          <div className="mt-5 flex justify-end">
            <button
              type="button"
              className="btn-primary"
              onClick={() => void next(mode, topic)}
            >
              下一題 →
            </button>
          </div>
        )}
      </section>

      <p className="text-caption leading-5 text-ink-mute">
        統計方式：{SIGNAL_STATS.stocks} 檔平均成交量 500
        張以上的上市櫃股票，比較訊號當天收盤價與 {HORIZON} 個交易日後的收盤價。K
        線型態與價格形態的判斷標準和個股頁相同。資料期間只有約一年，換一段時間結果可能不同；不構成投資建議。
      </p>
    </div>
  );
}

// ───────── 各題型畫面 ─────────
function Choices({
  items,
  answer,
  correct,
  onPick,
}: {
  items: { id: string; label: string }[];
  answer: string | null;
  correct?: string;
  onPick: (id: string) => void;
}) {
  return (
    <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap lg:mt-0 lg:grid">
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
              right
                ? "border-brand bg-brand text-white"
                : wrong
                  ? "border-warn bg-warn/10 text-warn"
                  : chosen
                    ? "border-brand bg-brand-soft text-brand"
                    : "border-line bg-surface text-ink hover:border-brand hover:text-brand disabled:hover:border-line disabled:hover:text-ink"
            }`}
          >
            {it.label}
            {right && " ✓"}
            {wrong && " ✗"}
          </button>
        );
      })}
    </div>
  );
}

function Reveal({ st, s, e }: { st: Stock; s: number; e: number }) {
  return (
    <p className="mt-2 text-body-sm text-ink-mute">
      這張圖是{" "}
      <b className="text-ink">
        {st.name}（{st.code}）
      </b>
      ，{fmtYmd(st.dates[s]!)}～{fmtYmd(st.dates[e - 1]!)}。
    </p>
  );
}

function LessonLink({ sig }: { sig: SignalDef }) {
  return (
    <Link
      href={`/learn?l=${sig.lesson}`}
      className="mt-2 inline-block text-body-sm text-brand hover:underline"
    >
      複習「{sig.topic}」這一課 →
    </Link>
  );
}

/** 圖例：各種輔助線的顏色代表什麼 */
function Legend({ show }: { show: Show }) {
  const items: [string, string, boolean?][] =
    show === "ma"
      ? [
          [MA5, "5 日線"],
          [MA20, "20 日線"],
        ]
      : show === "ma4"
        ? [
            [MA5, "5 日線"],
            [MA10, "10 日線"],
            [MA20, "20 日線"],
            [MA60, "60 日線"],
          ]
        : show === "boll"
          ? [
              [MA10, "上軌、下軌"],
              [MA20, "中軌（20 日線）", true],
            ]
          : show === "kd"
            ? [
                [MA5, "K"],
                [MA20, "D"],
              ]
            : show === "macd"
              ? [
                  [MA5, "DIF"],
                  [MA20, "DEA（訊號線）"],
                ]
              : [];
  if (!items.length) return null;
  return (
    <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-caption text-ink-soft">
      {items.map(([c, t, dash]) => (
        <span key={t} className="inline-flex items-center gap-1.5">
          <span
            className="h-0.5 w-4 rounded"
            style={
              dash
                ? {
                    backgroundImage: `linear-gradient(90deg, ${c} 50%, transparent 50%)`,
                    backgroundSize: "6px 2px",
                  }
                : { background: c }
            }
          />
          {t}
        </span>
      ))}
      {show === "macd" && <span>柱狀體＝DIF 減 DEA</span>}
    </p>
  );
}

/** 認圖題答完後的「怎麼看」說明 */
const HOW: Record<Show, (bull: boolean) => string> = {
  ma: () =>
    "看「前一天」和「當天」兩者的上下位置有沒有對調：前一天還在下（上），當天換到上（下）。兩條線糾纏在一起的盤整區最容易看錯。",
  ma4: () =>
    "當天四條均線由上到下剛好是 5、10、20、60 日線，前一天還不是這個順序。",
  hl: (b) =>
    `當天的收盤價${b ? "高過" : "低於"}前 20 天（黃色區域）的${b ? "最高" : "最低"}價（虛線）。要看「收盤」，盤中碰到又縮回去的不算。`,
  vol: (b) =>
    `看下方的成交量：當天的量柱比前 20 天平均高出一倍以上，K 線同時是${b ? "大漲的紅 K" : "大跌的黑 K"}。`,
  kd: (b) =>
    `看下方的 KD：橘色的 K 線${b ? "由下往上" : "由上往下"}穿過藍色的 D 線，而且發生在 ${b ? "25 以下" : "75 以上"}。`,
  rsi: (b) =>
    `看下方的 RSI：線當天剛好${b ? "往下穿過 30" : "往上穿過 70"}那條虛線。`,
  macd: (b) =>
    `看下方的 MACD 柱狀體：前一天還在零軸${b ? "下方（綠）" : "上方（紅）"}，當天翻到另一邊。`,
  boll: (b) =>
    `看收盤價：前一天還在通道內，當天收在${b ? "下軌之下" : "上軌之上"}。`,
  candle: () =>
    "這類型態要同時看 K 線的形狀和前面的走勢（漲了一段之後，還是跌了一段之後），同樣形狀出現在不同位置，名稱和意義都不一樣。",
  cp: () => "",
};

function SpotView({
  q,
  answer,
  onAnswer,
}: {
  q: Spot;
  answer: string | null;
  onAnswer: (a: string, ok: boolean) => void;
}) {
  const { st, s, e, opts, ans, sig } = q;
  const marks = opts.map((k, n) => ({
    i: k - s,
    v: st.bars[k]!.h,
    text: LETTERS[n]!,
    color: answer && k === ans ? UP : BRAND,
  }));
  const extra: Partial<MiniChartProps> = { marks };
  if (answer && sig.show === "hl") {
    const { hi, lo } = prevHL(st.bars, ans);
    extra.hlines = [
      {
        v: sig.bullish ? hi : lo,
        color: WARN,
        label: sig.bullish ? "前 20 天最高價" : "前 20 天最低價",
        dash: true,
      },
    ];
    extra.zones = [
      { i1: Math.max(0, ans - 20 - s), i2: ans - 1 - s, color: WARN },
    ];
  }
  if (answer && (sig.span ?? 1) > 1)
    extra.zones = [{ i1: ans - s - (sig.span! - 1), i2: ans - s, color: UP }];
  const props = chartFor(st, s, e, sig.show, extra);
  const correct = LETTERS[opts.indexOf(ans)]!;
  // 布林、RSI、KD 的「怎麼看」依位置（低檔或高檔）說明，不是依多空看法（例如突破上軌一般人也看漲）
  const dir =
    sig.show === "boll"
      ? sig.id === "bolllow"
      : sig.show === "rsi"
        ? sig.id === "rsilow"
        : sig.show === "kd"
          ? sig.id === "kdlow"
          : sig.bullish;
  return (
    <div>
      <p className="text-caption font-bold tracking-wide text-brand">
        認圖題・{sig.topic}
      </p>
      <h2 className="mt-1 text-pretty text-h2 text-ink">
        A～D 哪一天出現「{sig.name}」？
      </h2>
      <Legend show={sig.show} />
      {/* 平板、電腦：左邊圖、右邊選項與說明，圖才不會被拉得太扁，選項也跟圖在同一個畫面 */}
      <div className="mt-3 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-6">
        <MiniChart {...props} />
        <div>
          <Choices
            items={LETTERS.map((l) => ({ id: l, label: `${l} 這天` }))}
            answer={answer}
            correct={answer ? correct : undefined}
            onPick={(id) => onAnswer(id, id === correct)}
          />
          {answer && (
            <div className="mt-4 rounded-lg bg-sunken px-4 py-3 text-body leading-7 text-ink">
              <p className="font-bold">
                {answer === correct ? "答對了！" : `答案是 ${correct}。`}
              </p>
              <p className="mt-1 text-body-sm leading-6 text-ink-soft">
                {HOW[sig.show](dir)}
              </p>
              <p className="mt-1 text-body-sm leading-6 text-ink-soft">
                {sig.what}
              </p>
              <Reveal st={st} s={s} e={e} />
              <LessonLink sig={sig} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const SHAPE_TIP: Record<CandleKind, string> = {
  "長紅 K": "開低收高、實體很長，買方整天占上風。",
  "長黑 K": "開高收低、實體很長，賣方整天占上風。",
  長下影線: "盤中一度跌很深，收盤前又被買回來，代表下方有人承接。",
  長上影線: "盤中一度漲很多，收盤前又被賣回去，代表上方有賣壓。",
  十字線: "開盤價和收盤價幾乎一樣，上下都有影線，多空拉鋸、方向未定。",
};

function ShapeView({
  q,
  answer,
  onAnswer,
}: {
  q: Shape;
  answer: string | null;
  onAnswer: (a: string, ok: boolean) => void;
}) {
  const { st, s, e, i, ans, opts } = q;
  const props = chartFor(st, s, e, "hl", {
    zones: [{ i1: i - s, i2: i - s, color: BRAND }],
    marks: [{ i: i - s, v: st.bars[i]!.h, text: "這一根", color: BRAND }],
  });
  return (
    <div>
      <p className="text-caption font-bold tracking-wide text-brand">
        認圖題・K 線型態
      </p>
      <h2 className="mt-1 text-h2 text-ink">標示的這一根 K 線，屬於哪一種？</h2>
      {/* 平板、電腦：左邊圖、右邊選項與說明，圖才不會被拉得太扁，選項也跟圖在同一個畫面 */}
      <div className="mt-3 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-6">
        <MiniChart {...props} />
        <div>
          <Choices
            items={opts.map((o) => ({ id: o, label: o }))}
            answer={answer}
            correct={answer ? ans : undefined}
            onPick={(id) => onAnswer(id, id === ans)}
          />
          {answer && (
            <div className="mt-4 rounded-lg bg-sunken px-4 py-3 text-body leading-7 text-ink">
              <p className="font-bold">
                {answer === ans ? "答對了！" : `答案是「${ans}」。`}
              </p>
              <p className="mt-1 text-body-sm leading-6 text-ink-soft">
                {ans}：{SHAPE_TIP[ans]}單看一根 K
                線意義不大，要搭配它出現的位置：同樣是長下影線，跌了一段之後叫「錘子線」，漲了一段之後叫「上吊線」。
              </p>
              <Reveal st={st} s={s} e={e} />
              <Link
                href="/learn?l=p-candle-single"
                className="mt-2 inline-block text-body-sm text-brand hover:underline"
              >
                複習「K 線型態」這一課 →
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function CpView({
  q,
  answer,
  onAnswer,
}: {
  q: CpQ;
  answer: string | null;
  onAnswer: (a: string, ok: boolean) => void;
}) {
  const { st, p, s, e, ans, opts } = q;
  const bi = p.breakoutIndex!;
  const extra = cpDraw(p, s, !!answer);
  if (answer)
    extra.zones = [
      {
        i1: bi - s,
        i2: bi - s,
        color: BRAND,
        label: p.direction === "偏空" ? "跌破" : "突破",
      },
    ];
  const props = chartFor(st, s, e, "candle", extra);
  const lesson =
    ans === "三角收斂"
      ? "p-triangle"
      : ans === "W 底" || ans === "M 頭"
        ? "p-double"
        : "p-hs";
  return (
    <div>
      <p className="text-caption font-bold tracking-wide text-brand">
        認圖題・價格形態
      </p>
      <h2 className="mt-1 text-h2 text-ink">這段走勢是哪一種價格形態？</h2>
      <p className="mt-1 text-body-sm text-ink-soft">
        黃色虛線是形態的頸線或邊線。
      </p>
      {/* 平板、電腦：左邊圖、右邊選項與說明，圖才不會被拉得太扁，選項也跟圖在同一個畫面 */}
      <div className="mt-3 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-6">
        <MiniChart {...props} />
        <div>
          <Choices
            items={opts.map((o) => ({ id: o, label: o }))}
            answer={answer}
            correct={answer ? ans : undefined}
            onPick={(id) => onAnswer(id, id === ans)}
          />
          {answer && (
            <div className="mt-4 rounded-lg bg-sunken px-4 py-3 text-body leading-7 text-ink">
              <p className="font-bold">
                {answer === ans ? "答對了！" : `答案是「${ans}」。`}
              </p>
              <p className="mt-1 text-body-sm leading-6 text-ink-soft">
                {ans}：{CP_TIP[ans]}
                這張圖是程式依固定規則自動找出來的（和個股頁「價格形態」分頁相同），真實的形態常常沒有課本上那麼工整。
              </p>
              <Reveal st={st} s={s} e={e} />
              <Link
                href={`/learn?l=${lesson}`}
                className="mt-2 inline-block text-body-sm text-brand hover:underline"
              >
                複習「價格形態」這一課 →
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function JudgeView({
  q,
  answer,
  onAnswer,
}: {
  q: Judge;
  answer: string | null;
  onAnswer: (a: "up" | "down" | "unsure", ret: number) => void;
}) {
  const { st, sig, i, s, cp } = q;
  const e = answer ? i + HORIZON + 1 : i + 1;
  const ret = st.bars[i + HORIZON]!.c / st.bars[i]!.c - 1;
  const span = sig.span ?? 1;
  const sigZone = {
    i1: i - s - (span - 1),
    i2: i - s,
    color: BRAND,
    label: answer ? undefined : "訊號日",
  };
  const extra: Partial<MiniChartProps> = cp ? cpDraw(cp, s, true) : {};
  extra.zones = [sigZone];
  if (sig.show === "hl") {
    const { hi, lo } = prevHL(st.bars, i);
    extra.hlines = [
      sig.bullish
        ? { v: hi, color: WARN, label: "前 20 天最高價", dash: true }
        : { v: lo, color: WARN, label: "前 20 天最低價", dash: true },
    ];
  }
  if (answer)
    extra.zones = [
      sigZone,
      {
        i1: i - s + 1,
        i2: i - s + HORIZON,
        color: MUTE,
        label: `之後 ${HORIZON} 天`,
      },
    ];
  const props = chartFor(st, s, e, sig.show, extra);
  const stat = SIGNAL_STATS.signals[sig.id];
  const base = SIGNAL_STATS.base;
  const failed = sig.bullish ? ret <= 0 : ret > 0;
  // 看漲的訊號：上漲比例越高越有用；看跌的訊號：上漲比例越低越有用
  const edge = sig.bullish ? stat.up - base.up : base.up - stat.up;
  const few = stat.n < 100;
  return (
    <div>
      <p className="text-caption font-bold tracking-wide text-brand">
        判斷題・{sig.topic}
      </p>
      <h2 className="mt-1 text-pretty text-h2 text-ink">
        藍色{span > 1 ? "區塊" : "那天"}出現「{sig.name}」。之後 {HORIZON}{" "}
        個交易日，你覺得？
      </h2>
      <p className="mt-1 text-body-sm leading-6 text-ink-soft">{sig.what}</p>
      <Legend show={sig.show} />
      {/* 平板、電腦：左邊圖、右邊選項與說明，圖才不會被拉得太扁，選項也跟圖在同一個畫面 */}
      <div className="mt-3 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-6">
        <MiniChart {...props} />
        <div>
          <Choices
            items={[
              { id: "up", label: "偏漲" },
              { id: "down", label: "偏跌" },
              { id: "unsure", label: "看不出來" },
            ]}
            answer={answer}
            correct={
              answer && answer !== "unsure"
                ? ret > 0
                  ? "up"
                  : "down"
                : undefined
            }
            onPick={(id) => onAnswer(id as "up" | "down" | "unsure", ret)}
          />
          {answer && (
            <div className="mt-4 space-y-3">
              <div className="rounded-lg bg-sunken px-4 py-3">
                <p className="text-body text-ink">
                  實際結果：{HORIZON} 天後收盤
                  <b
                    className="num ml-1.5 text-lg"
                    style={{ color: ret > 0 ? UP : ret < 0 ? DOWN : undefined }}
                  >
                    {pct(ret)}
                  </b>
                  {answer === "unsure"
                    ? "。選「看不出來」是很誠實的答案，單一訊號本來就常常看不出來。"
                    : (answer === "up") === ret > 0
                      ? "，你猜中了。"
                      : "，這次沒猜中。"}
                </p>
                <Reveal st={st} s={s} e={i + HORIZON + 1} />
              </div>

              <div className="rounded-lg border border-line px-4 py-3">
                <p className="font-bold text-ink">全市場統計</p>
                <div className="mt-2 grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-caption text-ink-mute">出現這個訊號後</p>
                    <p className="num text-xl font-bold text-ink">{stat.up}%</p>
                    <p className="text-caption text-ink-mute">
                      上漲（共 {stat.n.toLocaleString()} 次）
                    </p>
                  </div>
                  <div>
                    <p className="text-caption text-ink-mute">隨便挑一天</p>
                    <p className="num text-xl font-bold text-ink">{base.up}%</p>
                    <p className="text-caption text-ink-mute">上漲</p>
                  </div>
                </div>
                <p className="mt-2 text-body-sm leading-6 text-ink-soft">
                  {Math.abs(edge) < 3
                    ? `兩者只差 ${Math.abs(stat.up - base.up).toFixed(1)} 個百分點，單看這個訊號，跟隨便挑一天差不多。`
                    : edge > 0
                      ? `這是${sig.bullish ? "看漲" : "看跌"}的訊號，出現後上漲的比例${sig.bullish ? "多了" : "少了"} ${edge.toFixed(1)} 個百分點，有一點點參考價值，但還是有很多次會失敗。`
                      : `這是${sig.bullish ? "看漲" : "看跌"}的訊號，出現後上漲的比例反而${sig.bullish ? "少了" : "多了"} ${(-edge).toFixed(1)} 個百分點，代表這段期間這個訊號常常是騙線。`}
                  {few &&
                    ` 這個訊號在這段期間只出現 ${stat.n} 次，次數還太少，數字參考就好。`}
                </p>
              </div>

              <div
                className={
                  failed
                    ? "alert-warn !py-3"
                    : "rounded-lg border border-line px-4 py-3"
                }
              >
                <p className={`font-bold ${failed ? "text-warn" : "text-ink"}`}>
                  {failed ? "這次是騙線" : "這次有效，但要小心這種騙線"}
                </p>
                <p className="mt-1 text-body-sm leading-7">{sig.trap}</p>
                <LessonLink sig={sig} />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
