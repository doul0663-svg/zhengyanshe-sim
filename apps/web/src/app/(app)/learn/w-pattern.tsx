'use client';

import { C2, C4, CandleGallery, ChoiceQuiz, DOWN, Frame, MiniChart, UP, WARN, makeBars, makeVol, type OHLC } from './kit';
import { CaseChart, startOf, ymd, type Daily } from './cases';

/** 第 6 級：型態學。型態圖是示意用的模擬走勢；K 線型態的真實案例由程式在真實日 K 裡自動找。 */

const k = (o: number, h: number, l: number, c: number): OHLC => ({ o, h, l, c });

function Singles() {
  return (
    <CandleGallery
      hint="看形狀，也要看出現在哪裡"
      items={[
        { name: '長紅 K', bars: [k(92, 109, 91, 108)], desc: '從開盤一路漲到收盤，買方強。', tone: 'up' },
        { name: '長黑 K', bars: [k(108, 109, 91, 92)], desc: '從開盤一路跌到收盤，賣方強。', tone: 'down' },
        { name: '錘子／上吊線', bars: [k(104, 106, 90, 105.5)], desc: '長下影線：盤中被賣低又被買回。', tone: 'mute' },
        { name: '倒錘／流星線', bars: [k(95.5, 110, 94, 94.8)], desc: '長上影線：盤中衝高又被賣回。', tone: 'mute' },
        { name: '十字線', bars: [k(100, 106, 94, 100.2)], desc: '開盤≒收盤：多空拉鋸、猶豫。', tone: 'mute' },
      ]}
    />
  );
}

function Combos() {
  return (
    <CandleGallery
      hint="兩、三根 K 棒合起來看"
      items={[
        { name: '多頭吞噬', bars: [k(104, 105, 99, 100), k(99, 107, 98, 106)], desc: '紅 K 實體整個包住前一根黑 K。', tone: 'up' },
        { name: '空頭吞噬', bars: [k(100, 105, 99, 104), k(105, 106, 97, 98)], desc: '黑 K 實體整個包住前一根紅 K。', tone: 'down' },
        { name: '晨星', bars: [k(108, 109, 99, 100), k(98, 99.5, 96, 97.5), k(99, 107, 98.5, 106)], desc: '長黑、小 K、長紅：跌勢可能止住。', tone: 'up' },
        { name: '夜星', bars: [k(100, 109, 99, 108), k(110, 112, 109, 110.5), k(109, 109.5, 100, 101)], desc: '長紅、小 K、長黑：漲勢可能轉弱。', tone: 'down' },
      ]}
    />
  );
}

const view = (d: Daily) => {
  const s = startOf(d);
  return { bars: d.bars.slice(s), dates: d.dates.slice(s) };
};

function CaseSingle() {
  return (
    <CaseChart
      code="2330"
      name="台積電"
      n={120}
      build={(d) => {
        const v = view(d);
        const found: { i: number; type: 'low' | 'high' }[] = [];
        v.bars.forEach((b, i) => {
          const body = Math.abs(b.c - b.o);
          const range = b.h - b.l;
          if (range <= 0) return;
          const lowS = Math.min(b.o, b.c) - b.l;
          const upS = b.h - Math.max(b.o, b.c);
          if (lowS >= body * 2 && lowS >= range * 0.55 && upS <= range * 0.15) found.push({ i, type: 'low' });
          else if (upS >= body * 2 && upS >= range * 0.55 && lowS <= range * 0.15) found.push({ i, type: 'high' });
        });
        const recent = found.slice(-4);
        const last = recent.at(-1);
        return {
          chart: { bars: v.bars, marks: recent.map((f) => (f.type === 'low' ? { i: f.i, v: v.bars[f.i]!.l, text: '長下影', color: C4, below: true } : { i: f.i, v: v.bars[f.i]!.h, text: '長上影', color: WARN })) },
          caption: last ? (
            <>
              程式在最近 120 天找到 {found.length} 根「影線特別長、實體很小」的 K 棒，圖上標出最近的 {recent.length} 根。最近一根在 {ymd(v.dates[last.i]!)}，是{last.type === 'low' ? '長下影線' : '長上影線'}。看看它出現在漲了一段之後，還是跌了一段之後——同樣的形狀，位置不同，名字和意思也不同。
            </>
          ) : (
            '最近 120 天沒有找到明顯的長影線 K 棒。'
          ),
        };
      }}
    />
  );
}

function CaseCombo() {
  return (
    <CaseChart
      code="TAIEX"
      name="加權指數"
      n={120}
      build={(d) => {
        const v = view(d);
        const found: { i: number; up: boolean }[] = [];
        for (let i = 1; i < v.bars.length; i++) {
          const a = v.bars[i - 1]!;
          const b = v.bars[i]!;
          const bodyA = Math.abs(a.c - a.o);
          if (bodyA / a.o < 0.002) continue;
          if (a.c < a.o && b.c > b.o && b.o <= a.c && b.c >= a.o) found.push({ i, up: true });
          if (a.c > a.o && b.c < b.o && b.o >= a.c && b.c <= a.o) found.push({ i, up: false });
        }
        const recent = found.slice(-5);
        return {
          chart: { bars: v.bars, marks: recent.map((f) => (f.up ? { i: f.i, v: v.bars[f.i]!.l, text: '多頭吞噬', color: UP, below: true } : { i: f.i, v: v.bars[f.i]!.h, text: '空頭吞噬', color: DOWN })) },
          caption: recent.length ? (
            <>
              最近 120 天，大盤出現 {found.filter((f) => f.up).length} 次多頭吞噬、{found.filter((f) => !f.up).length} 次空頭吞噬。最近一次在 {ymd(v.dates[recent.at(-1)!.i]!)}。對照之後幾天的走勢：有些真的轉向了，有些沒有——所以型態只是「線索」，不是保證。
            </>
          ) : (
            '最近 120 天沒有出現吞噬型態。'
          ),
        };
      }}
    />
  );
}

// 型態圖（模擬）
function PatternPic({ title, hint, bars, neck, marks, vol, note }: { title?: string; hint: string; bars: OHLC[]; neck?: { i1: number; v1: number; i2: number; v2: number; color?: string; label?: string }[]; marks?: { i: number; v: number; text: string; color: string; below?: boolean }[]; vol?: number[]; note: string }) {
  return (
    <Frame title={title ?? '圖解'} hint={hint}>
      <MiniChart bars={bars} compact height={180} vol={vol} segs={(neck ?? []).map((n) => ({ ...n, color: n.color ?? C2, width: 2, dash: true }))} marks={marks} />
      <p className="mt-2 text-body-sm leading-6 text-ink-soft">{note}</p>
    </Frame>
  );
}

const HS = makeBars([[0, 100], [10, 112], [16, 104], [26, 120], [34, 104], [42, 112], [48, 104], [56, 94]], 31, 0.008);
function Hs() {
  return (
    <PatternPic
      hint="頭肩頂：三個高點，中間最高"
      bars={HS}
      vol={makeVol(HS, 4, (i) => (i < 12 ? 1.6 : i < 28 ? 1.2 : i < 48 ? 0.8 : 1.5))}
      neck={[{ i1: 14, v1: 104, i2: 56, v2: 103.5 }]}
      marks={[
        { i: 10, v: 113.5, text: '左肩', color: DOWN },
        { i: 26, v: 121.5, text: '頭', color: DOWN },
        { i: 42, v: 113.5, text: '右肩', color: DOWN },
        { i: 50, v: 100, text: '跌破頸線', color: WARN, below: true },
      ]}
      note="虛線是頸線（連接兩個低點）。注意成交量：左肩最大、右肩變小，代表追價的人越來越少。收盤跌破頸線，型態才算完成。頭肩底則是整個上下顛倒。"
    />
  );
}

const M = makeBars([[0, 100], [12, 118], [20, 108], [30, 117.5], [40, 100]], 41, 0.008);
const W = makeBars([[0, 118], [12, 100], [20, 110], [30, 100.5], [40, 118]], 42, 0.008);
function Double() {
  return (
    <Frame title="圖解" hint="M 頭與 W 底">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <p className="mb-1 text-body-sm font-bold text-down">M 頭（雙重頂）</p>
          <MiniChart bars={M} compact height={140} segs={[{ i1: 14, v1: 108, i2: 40, v2: 108, color: C2, dash: true }]} marks={[{ i: 12, v: 119.5, text: '頂 1', color: DOWN }, { i: 30, v: 119.5, text: '頂 2', color: DOWN }]} />
        </div>
        <div>
          <p className="mb-1 text-body-sm font-bold text-up">W 底（雙重底）</p>
          <MiniChart bars={W} compact height={140} segs={[{ i1: 14, v1: 110, i2: 40, v2: 110, color: C2, dash: true }]} marks={[{ i: 12, v: 98.5, text: '底 1', color: UP, below: true }, { i: 30, v: 98.5, text: '底 2', color: UP, below: true }]} />
        </div>
      </div>
      <p className="mt-2 text-body-sm leading-6 text-ink-soft">兩次碰到差不多的高點（或低點）都過不去，虛線是頸線。M 頭跌破頸線、W 底站上頸線，才算完成；兩個頂（底）之間隔越久，通常被認為越有意義。</p>
    </Frame>
  );
}

const T1 = makeBars([[0, 100], [6, 118], [12, 104], [18, 114], [24, 107], [30, 111], [34, 109], [40, 120]], 51, 0.006);
const T2 = makeBars([[0, 100], [6, 115], [12, 104], [18, 115], [24, 108], [30, 115], [34, 112], [40, 124]], 52, 0.006);
const T3 = makeBars([[0, 120], [6, 104], [12, 116], [18, 104], [24, 111], [30, 104], [34, 107], [40, 94]], 53, 0.006);
function Triangles() {
  const box = (name: string, bars: OHLC[], segs: { i1: number; v1: number; i2: number; v2: number }[], tone: string, desc: string) => (
    <div>
      <p className={`mb-1 text-body-sm font-bold ${tone}`}>{name}</p>
      <MiniChart bars={bars} compact height={120} segs={segs.map((s) => ({ ...s, color: C2, dash: true }))} />
      <p className="mt-1 text-caption leading-5 text-ink-soft">{desc}</p>
    </div>
  );
  return (
    <Frame title="圖解" hint="三種三角形">
      <div className="grid gap-3 sm:grid-cols-3">
        {box('對稱三角形', T1, [{ i1: 6, v1: 118.5, i2: 34, v2: 110 }, { i1: 12, v1: 103.5, i2: 34, v2: 108.5 }], 'text-ink', '高點越來越低、低點越來越高，方向未定。')}
        {box('上升三角形', T2, [{ i1: 6, v1: 115.5, i2: 34, v2: 115.5 }, { i1: 12, v1: 103.5, i2: 34, v2: 111.5 }], 'text-up', '上緣水平、下緣往上：買方越來越積極。')}
        {box('下降三角形', T3, [{ i1: 6, v1: 103.5, i2: 34, v2: 103.5 }, { i1: 12, v1: 116.5, i2: 34, v2: 107.5 }], 'text-down', '下緣水平、上緣往下：賣方越來越積極。')}
      </div>
    </Frame>
  );
}

const FLAG = makeBars([[0, 100], [10, 120], [14, 117], [17, 119], [21, 115], [24, 117], [28, 113], [38, 132]], 61, 0.006);
const WEDGE = makeBars([[0, 100], [8, 110], [13, 106], [19, 114], [23, 111], [28, 116], [31, 114.5], [40, 102]], 62, 0.006);
function Flags() {
  return (
    <Frame title="圖解" hint="旗形與楔形">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <p className="mb-1 text-body-sm font-bold text-up">上升旗形</p>
          <MiniChart bars={FLAG} compact height={140} vol={makeVol(FLAG, 7, (i) => (i < 11 ? 1.8 : i < 29 ? 0.6 : 1.7))} segs={[{ i1: 10, v1: 121, i2: 28, v2: 115, color: C2, dash: true }, { i1: 11, v1: 116, i2: 28, v2: 111.5, color: C2, dash: true }]} />
          <p className="mt-1 text-caption leading-5 text-ink-soft">急漲（旗桿）後，小幅往下整理（旗面），量縮；再帶量往上突破。</p>
        </div>
        <div>
          <p className="mb-1 text-body-sm font-bold text-down">上升楔形</p>
          <MiniChart bars={WEDGE} compact height={140} segs={[{ i1: 8, v1: 111, i2: 31, v2: 117 }, { i1: 13, v1: 105, i2: 31, v2: 113.5 }].map((s) => ({ ...s, color: C2, dash: true }))} />
          <p className="mt-1 text-caption leading-5 text-ink-soft">兩條線都往上、但越收越窄：漲勢越來越吃力，常被視為轉弱的訊號。</p>
        </div>
      </div>
    </Frame>
  );
}

const B1 = makeBars([[0, 100], [8, 108], [12, 103], [16, 108], [20, 116]], 71, 0.008);
const B2 = makeBars([[0, 100], [8, 108], [12, 103], [16, 108], [18, 110], [20, 104]], 72, 0.008);
function ConfirmQuiz() {
  return (
    <ChoiceQuiz
      cols={2}
      items={[
        { q: '價格往上突破 108 的壓力，量也放大、之後幾天站穩。', chart: { bars: B1, vol: makeVol(B1, 1, (i) => (i > 16 ? 2.2 : 0.8)), hlines: [{ v: 108.5, color: C2 }] }, options: ['比較像真突破', '比較像假突破'], answer: 0, why: '帶量突破、收盤站穩在壓力之上，是一般認為比較可靠的突破。' },
        { q: '價格盤中衝過 108，但量沒有放大，隔兩天又跌回來。', chart: { bars: B2, vol: makeVol(B2, 2, () => 0.8), hlines: [{ v: 108.5, color: C2 }] }, options: ['比較像真突破', '比較像假突破'], answer: 1, why: '沒有量、又很快跌回壓力之下，是常見的假突破。所以很多人會等「收盤確認」或「站穩幾天」再判斷。' },
      ]}
    />
  );
}

export const PATTERN: Record<string, () => React.ReactNode> = {
  'candle-singles': Singles,
  'candle-combos': Combos,
  'case-single': CaseSingle,
  'case-combo': CaseCombo,
  'hs-pic': Hs,
  'double-pic': Double,
  'triangle-pic': Triangles,
  'flag-pic': Flags,
  'confirm-quiz': ConfirmQuiz,
};

