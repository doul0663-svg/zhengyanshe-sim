'use client';

import { C1, C2, C3, C4, ChartLab, ChoiceQuiz, DOWN, Frame, Legend, MiniChart, UP, WARN, boll, kd, macd, makeBars, makeVol, rsi, sma, type OHLC } from './kit';
import { CaseChart, f0, f1, startOf, ymd, type Daily } from './cases';

/** 第 4 級：技術面。模擬圖可以拉參數；真實案例由程式在台積電、大盤的真實走勢裡自動找。 */

const closes = (b: OHLC[]) => b.map((x) => x.c);
const view = (d: Daily) => {
  const s = startOf(d);
  return { s, bars: d.bars.slice(s), dates: d.dates.slice(s), vol: d.vol.slice(s), cut: <T,>(a: T[]) => a.slice(s) };
};
/** 最後一次 a 由下往上穿越 b（dir=1）或由上往下（dir=-1） */
function lastCross(a: (number | null)[], b: (number | null)[], from: number, dir: 1 | -1 | 0 = 0) {
  for (let i = a.length - 1; i > from; i--) {
    const [a0, a1, b0, b1] = [a[i - 1], a[i], b[i - 1], b[i]];
    if (a0 == null || a1 == null || b0 == null || b1 == null) continue;
    const up = a0 <= b0 && a1 > b1;
    const dn = a0 >= b0 && a1 < b1;
    if ((dir >= 0 && up) || (dir <= 0 && dn)) return { i, up };
  }
  return null;
}

// 模擬資料（固定種子，每次看到的都一樣）
const TREND = makeBars([[0, 100], [25, 96], [55, 124], [75, 116], [100, 132]], 11);
const SIDE = makeBars([[0, 100], [10, 104], [20, 98], [30, 105], [40, 97], [50, 104], [60, 98], [70, 105], [80, 99]], 5, 0.014);
const STRONG = makeBars([[0, 100], [15, 99], [55, 140], [70, 128], [80, 131]], 21, 0.01);

// K 線：真實案例
function CaseCandle() {
  return (
    <CaseChart
      code="2330"
      name="台積電"
      n={40}
      build={(d) => {
        const v = view(d);
        let r = -1;
        let g = -1;
        v.bars.forEach((b, i) => {
          const body = (b.c - b.o) / b.o;
          if (body > 0 && (r < 0 || body > (v.bars[r]!.c - v.bars[r]!.o) / v.bars[r]!.o)) r = i;
          if (body < 0 && (g < 0 || body < (v.bars[g]!.c - v.bars[g]!.o) / v.bars[g]!.o)) g = i;
        });
        const marks = [];
        if (r >= 0) marks.push({ i: r, v: v.bars[r]!.h, text: '最長紅 K', color: UP });
        if (g >= 0) marks.push({ i: g, v: v.bars[g]!.l, text: '最長黑 K', color: DOWN, below: true });
        const desc = (i: number) => `${ymd(v.dates[i]!)}，開 ${f1(v.bars[i]!.o)}、收 ${f1(v.bars[i]!.c)}（${f1(((v.bars[i]!.c - v.bars[i]!.o) / v.bars[i]!.o) * 100)}%）`;
        return {
          chart: { bars: v.bars, marks },
          caption: (
            <>
              最近 40 個交易日裡，實體最長的紅 K 在 {r >= 0 ? desc(r) : '—'}；最長的黑 K 在 {g >= 0 ? desc(g) : '—'}。實體越長，代表那天從開盤到收盤，買方（或賣方）越強勢。
            </>
          ),
        };
      }}
    />
  );
}

// 均線
function MaLab() {
  return (
    <ChartLab
      hint="拉動天數，看均線怎麼變"
      sliders={[
        { key: 'a', label: '短均線', def: 5, min: 3, max: 20, unit: ' 日' },
        { key: 'b', label: '長均線', def: 20, min: 10, max: 60, unit: ' 日' },
      ]}
      render={(v) => ({ bars: TREND, overlays: [{ values: sma(closes(TREND), v.a!), color: C1 }, { values: sma(closes(TREND), v.b!), color: C2 }] })}
      legend={(v) => [
        { color: C1, label: `${v.a} 日均線` },
        { color: C2, label: `${v.b} 日均線` },
      ]}
      note={(v) => (v.a! >= v.b! ? '短均線的天數要比長均線少。' : `天數越少，均線越貼近 K 線、轉向越快；天數越多越平滑、越慢。短線（${v.a} 日）由下往上穿過長線（${v.b} 日）叫黃金交叉，反過來叫死亡交叉。`)}
    />
  );
}

function CaseMa() {
  return (
    <CaseChart
      code="2330"
      name="台積電"
      n={120}
      build={(d) => {
        const v = view(d);
        const m5 = sma(closes(d.bars), 5);
        const m20 = sma(closes(d.bars), 20);
        const x = lastCross(m5, m20, v.s);
        const marks = x ? [{ i: x.i - v.s, v: x.up ? v.bars[x.i - v.s]!.l : v.bars[x.i - v.s]!.h, text: x.up ? '黃金交叉' : '死亡交叉', color: x.up ? UP : DOWN, below: x.up }] : [];
        return {
          chart: { bars: v.bars, overlays: [{ values: v.cut(m5), color: C1 }, { values: v.cut(m20), color: C2 }], marks },
          legend: [{ color: C1, label: '5 日均線' }, { color: C2, label: '20 日均線' }],
          caption: x ? (
            <>
              最近一次是 {ymd(d.dates[x.i]!)} 的{x.up ? '黃金交叉（5 日線往上穿過 20 日線）' : '死亡交叉（5 日線往下穿過 20 日線）'}，當天收盤 {f1(d.bars[x.i]!.c)} 元，到最新收盤 {f1(d.bars.at(-1)!.c)} 元，變動 {f1(((d.bars.at(-1)!.c - d.bars[x.i]!.c) / d.bars[x.i]!.c) * 100)}%。交叉是「已經發生的事」，之後漲跌並不保證。
            </>
          ) : (
            '這段期間 5 日線和 20 日線沒有交叉。'
          ),
        };
      }}
    />
  );
}

// 成交量
const mk = (a: [number, number][], seed: number) => makeBars(a, seed, 0.01);
const VQ1 = mk([[0, 100], [14, 112]], 3);
const VQ2 = mk([[0, 100], [14, 112]], 4);
const VQ3 = mk([[0, 110], [10, 106], [14, 96]], 6);
function VolQuiz() {
  return (
    <ChoiceQuiz
      items={[
        { q: '價格上漲、成交量也越來越大，常被解讀為？', chart: { bars: VQ1, vol: makeVol(VQ1, 1, (i) => 0.4 + i * 0.12) }, options: ['價漲量增：買盤積極', '價漲量縮：追價意願低', '價跌量增：賣壓大'], answer: 0, why: '價漲量增，代表願意用更高價格買的人變多。但若在大漲很久之後爆出極大量，也可能是「出貨」，要看位置。' },
        { q: '價格還在漲，成交量卻越來越小？', chart: { bars: VQ2, vol: makeVol(VQ2, 2, (i) => 2 - i * 0.12) }, options: ['價漲量增', '價漲量縮：追價力道減弱', '量價沒有關係'], answer: 1, why: '漲勢中量縮，代表追高的人變少，常被視為動能減弱的警訊之一。' },
        { q: '價格急跌，成交量突然放大？', chart: { bars: VQ3, vol: makeVol(VQ3, 3, (i) => (i > 10 ? 2.6 : 0.8)) }, options: ['價漲量增', '價跌量縮', '價跌量增：賣壓湧出'], answer: 2, why: '急跌又爆量，代表很多人急著賣。如果是在長期下跌的末端，也可能是恐慌賣壓宣洩。' },
      ]}
    />
  );
}

function CaseVolume() {
  return (
    <CaseChart
      code="2330"
      name="台積電"
      n={120}
      build={(d) => {
        const v = view(d);
        let mx = 0;
        v.vol.forEach((x, i) => {
          if (x > v.vol[mx]!) mx = i;
        });
        const b = v.bars[mx]!;
        const prev = v.bars[mx - 1]?.c ?? b.o;
        const chg = ((b.c - prev) / prev) * 100;
        const avg = v.vol.reduce((s, x) => s + x, 0) / v.vol.length;
        return {
          chart: { bars: v.bars, vol: v.vol, marks: [{ i: mx, v: chg >= 0 ? b.h : b.l, text: '量最大', color: WARN, below: chg < 0 }] },
          caption: (
            <>
              最近 120 天成交量最大的一天是 {ymd(v.dates[mx]!)}：成交約 {f0(v.vol[mx]!)} 張，是平均（{f0(avg)} 張）的 {f1(v.vol[mx]! / avg)} 倍，當天 {chg >= 0 ? '上漲' : '下跌'} {f1(Math.abs(chg))}%。爆量的日子常常是市場有重大消息、看法分歧很大的時候。
            </>
          ),
        };
      }}
    />
  );
}

// MACD
function MacdPic() {
  const m = macd(closes(TREND));
  return (
    <Frame title="圖解" hint="柱狀圖＝快線（DIF）減慢線（DEA）">
      <MiniChart bars={TREND} sub={{ label: 'MACD', bars: m.hist, lines: [{ values: m.dif, color: C1 }, { values: m.dea, color: C2 }], hlines: [0] }} height={170} />
      <Legend items={[{ color: C1, label: 'DIF（快線）' }, { color: C2, label: 'DEA（慢線）' }, { color: UP, label: '柱狀圖：紅＝多方動能' }, { color: DOWN, label: '綠＝空方動能' }]} />
      <p className="mt-2 text-body-sm leading-6 text-ink-soft">注意看：股價開始轉彎之前，柱狀圖通常會先「縮短」。柱子由綠翻紅、由紅翻綠，就是快慢線交叉的時候。</p>
    </Frame>
  );
}

function CaseMacd() {
  return (
    <CaseChart
      code="2330"
      name="台積電"
      n={120}
      build={(d) => {
        const v = view(d);
        const m = macd(closes(d.bars));
        let flip = -1;
        for (let i = m.hist.length - 1; i > v.s; i--) if (Math.sign(m.hist[i]!) !== Math.sign(m.hist[i - 1]!)) {
          flip = i;
          break;
        }
        const up = flip >= 0 && m.hist[flip]! > 0;
        return {
          chart: { bars: v.bars, height: 160, sub: { label: 'MACD', bars: v.cut(m.hist), lines: [{ values: v.cut(m.dif), color: C1 }, { values: v.cut(m.dea), color: C2 }], hlines: [0] }, marks: flip >= 0 ? [{ i: flip - v.s, v: up ? v.bars[flip - v.s]!.l : v.bars[flip - v.s]!.h, text: up ? '翻紅' : '翻綠', color: up ? UP : DOWN, below: up }] : [] },
          caption: flip >= 0 ? <>最近一次柱狀圖{up ? '由綠翻紅' : '由紅翻綠'}是 {ymd(d.dates[flip]!)}，之後到最新收盤，股價變動 {f1(((d.bars.at(-1)!.c - d.bars[flip]!.c) / d.bars[flip]!.c) * 100)}%。MACD 是用均線算的，所以訊號會比股價晚幾天出現。</> : '這段期間柱狀圖沒有翻轉。',
        };
      }}
    />
  );
}

// KD
function KdPic() {
  const k = kd(STRONG);
  let dull = 0;
  k.K.forEach((x) => x > 80 && dull++);
  return (
    <Frame title="圖解" hint="強勢上漲時，KD 會一直黏在 80 以上">
      <MiniChart bars={STRONG} height={160} sub={{ label: 'KD', lines: [{ values: k.K, color: C1 }, { values: k.D, color: C2 }], hlines: [20, 80], range: [0, 100] }} />
      <Legend items={[{ color: C1, label: 'K' }, { color: C2, label: 'D' }]} />
      <p className="mt-2 text-body-sm leading-6 text-ink-soft">
        這段模擬走勢裡，K 值有 {dull} 天在 80 以上。如果一看到「超過 80」就當作過熱賣出，會錯過大半段漲勢——這就是「高檔鈍化」。
      </p>
    </Frame>
  );
}

function CaseKd() {
  return (
    <CaseChart
      code="2330"
      name="台積電"
      n={120}
      build={(d) => {
        const v = view(d);
        const k = kd(d.bars);
        const K = v.cut(k.K);
        // 找最長的連續 K>80 或 K<20
        let best = { len: 0, end: -1, hi: true };
        let run = 0;
        let hi = true;
        K.forEach((x, i) => {
          const h = x > 80;
          const l = x < 20;
          if (h || l) {
            run = run && hi === h ? run + 1 : 1;
            hi = h;
            if (run > best.len) best = { len: run, end: i, hi: h };
          } else run = 0;
        });
        const st = best.end - best.len + 1;
        return {
          chart: { bars: v.bars, height: 160, sub: { label: 'KD', lines: [{ values: K, color: C1 }, { values: v.cut(k.D), color: C2 }], hlines: [20, 80], range: [0, 100] }, zones: best.len >= 2 ? [{ i1: st, i2: best.end, color: best.hi ? UP : DOWN, label: best.hi ? '高檔' : '低檔' }] : [] },
          caption:
            best.len >= 2 ? (
              <>
                {ymd(v.dates[st]!)}～{ymd(v.dates[best.end]!)}，K 值連續 {best.len} 天{best.hi ? '在 80 以上' : '在 20 以下'}；這段期間股價從 {f1(v.bars[st]!.c)} 元走到 {f1(v.bars[best.end]!.c)} 元。{best.hi ? '「超買」不等於馬上會跌。' : '「超賣」不等於馬上會漲。'}
              </>
            ) : (
              '這段期間 K 值沒有連續停在 80 以上或 20 以下。'
            ),
        };
      }}
    />
  );
}

// RSI
function RsiLab() {
  return (
    <ChartLab
      hint="天數越短，RSI 越敏感"
      sliders={[{ key: 'n', label: 'RSI 天數', def: 14, min: 5, max: 30, unit: ' 日' }]}
      render={(v) => ({ bars: TREND, height: 160, sub: { label: `RSI(${v.n})`, lines: [{ values: rsi(closes(TREND), v.n!), color: C3 }], hlines: [30, 70], range: [0, 100] } })}
      note={(v) => {
        const r = rsi(closes(TREND), v.n!).filter((x): x is number => x !== null);
        const over = r.filter((x) => x > 70 || x < 30).length;
        return `用 ${v.n} 日計算，這段走勢有 ${over} 天超過 70 或低於 30。天數短，訊號多但雜；天數長，訊號少但慢。常用的是 14 日。`;
      }}
    />
  );
}

function CaseRsi() {
  return (
    <CaseChart
      code="TAIEX"
      name="加權指數"
      n={120}
      build={(d) => {
        const v = view(d);
        const r = v.cut(rsi(closes(d.bars), 14));
        let hi = -1;
        let lo = -1;
        r.forEach((x, i) => {
          if (x === null) return;
          if (hi < 0 || x > r[hi]!) hi = i;
          if (lo < 0 || x < r[lo]!) lo = i;
        });
        if (hi < 0) return null;
        return {
          chart: { bars: v.bars, height: 160, sub: { label: 'RSI(14)', lines: [{ values: r, color: C3 }], hlines: [30, 70], range: [0, 100] }, marks: [{ i: hi, v: v.bars[hi]!.h, text: `RSI ${f0(r[hi]!)}`, color: UP }, { i: lo, v: v.bars[lo]!.l, text: `RSI ${f0(r[lo]!)}`, color: DOWN, below: true }] },
          caption: (
            <>
              最近 120 天，大盤 RSI 最高是 {ymd(v.dates[hi]!)} 的 {f0(r[hi]!)}，最低是 {ymd(v.dates[lo]!)} 的 {f0(r[lo]!)}。對照上面的 K 線看看：RSI 到高點時，股價後來是馬上跌，還是繼續漲了一陣子？
            </>
          ),
        };
      }}
    />
  );
}

// 布林通道
function BollLab() {
  return (
    <ChartLab
      hint="改變寬度（幾個標準差），看價格碰到上下軌的次數"
      sliders={[{ key: 'k', label: '寬度', def: 2, min: 1, max: 3, step: 0.5, unit: ' 倍' }]}
      render={(v) => {
        const b = boll(closes(TREND), 20, v.k!);
        return { bars: TREND, overlays: [{ values: b.up, color: C3 }, { values: b.mid, color: C2, dash: true }, { values: b.low, color: C3 }] };
      }}
      legend={() => [
        { color: C3, label: '上軌、下軌' },
        { color: C2, label: '中軌（20 日均線）', dash: true },
      ]}
      note={(v) => {
        const b = boll(closes(TREND), 20, v.k!);
        const out = TREND.filter((x, i) => b.up[i] !== null && (x.c > b.up[i]! || x.c < b.low[i]!)).length;
        return `寬度 ${v.k} 倍時，有 ${out} 天收盤在通道外面。一般用 2 倍：理論上大約 95% 的時間價格會在通道內，但趨勢強時會「沿著上軌（或下軌）走」。`;
      }}
    />
  );
}

function CaseBoll() {
  return (
    <CaseChart
      code="2330"
      name="台積電"
      n={120}
      build={(d) => {
        const v = view(d);
        const b = boll(closes(d.bars), 20, 2);
        const up = v.cut(b.up);
        const lo = v.cut(b.low);
        const mid = v.cut(b.mid);
        let nar = -1;
        mid.forEach((m, i) => {
          if (m === null) return;
          const w = (up[i]! - lo[i]!) / m;
          if (nar < 0 || w < (up[nar]! - lo[nar]!) / mid[nar]!) nar = i;
        });
        if (nar < 0) return null;
        const w = ((up[nar]! - lo[nar]!) / mid[nar]!) * 100;
        const wNow = ((up.at(-1)! - lo.at(-1)!) / mid.at(-1)!) * 100;
        return {
          chart: { bars: v.bars, overlays: [{ values: up, color: C3 }, { values: mid, color: C2, dash: true }, { values: lo, color: C3 }], zones: [{ i1: Math.max(0, nar - 2), i2: Math.min(v.bars.length - 1, nar + 2), color: WARN, label: '最窄' }] },
          legend: [{ color: C3, label: '上軌、下軌' }, { color: C2, label: '中軌', dash: true }],
          caption: (
            <>
              通道最窄的時候在 {ymd(v.dates[nar]!)}，上下軌只差中軌的 {f1(w)}%（最新是 {f1(wNow)}%）。通道收窄代表波動變小，常被說是「醞釀變盤」，但往上或往下突破，事前並不知道。
            </>
          ),
        };
      }}
    />
  );
}

// 支撐與壓力
function CaseSr() {
  return (
    <CaseChart
      code="TAIEX"
      name="加權指數"
      n={60}
      build={(d) => {
        const v = view(d);
        const hi = Math.max(...v.bars.map((b) => b.h));
        const lo = Math.min(...v.bars.map((b) => b.l));
        const near = (x: number, t: number) => Math.abs(x - t) / t < 0.012;
        const touchHi = v.bars.filter((b) => near(b.h, hi)).length;
        const touchLo = v.bars.filter((b) => near(b.l, lo)).length;
        const last = v.bars.at(-1)!.c;
        return {
          chart: { bars: v.bars, hlines: [{ v: hi, color: UP, label: `壓力 ${f0(hi)}` }, { v: lo, color: C4, label: `支撐 ${f0(lo)}` }] },
          caption: (
            <>
              最近 60 個交易日，大盤最高 {f0(hi)} 點（有 {touchHi} 天碰到附近）、最低 {f0(lo)} 點（有 {touchLo} 天碰到附近）。最新收盤 {f0(last)} 點，離壓力 {f1(((hi - last) / last) * 100)}%、離支撐 {f1(((last - lo) / last) * 100)}%。碰到越多次的價位，越多人記得、越容易有反應。
            </>
          ),
        };
      }}
    />
  );
}

// 趨勢線
function TrendlinePic() {
  const bars = makeBars([[0, 100], [8, 108], [14, 103], [24, 115], [30, 110], [40, 122], [46, 117], [56, 128]], 9, 0.008);
  const lows = [14, 30, 46].map((i) => ({ i, v: Math.min(...bars.slice(i - 2, i + 3).map((b) => b.l)) }));
  const slope = (lows[2]!.v - lows[0]!.v) / (lows[2]!.i - lows[0]!.i);
  const at = (i: number) => lows[0]!.v + slope * (i - lows[0]!.i);
  const off = Math.max(...bars.slice(30, 50).map((b, j) => b.h - at(30 + j)));
  return (
    <Frame title="圖解" hint="上升趨勢線：連接越來越高的低點">
      <MiniChart
        bars={bars}
        segs={[
          { i1: 2, v1: at(2), i2: 56, v2: at(56), color: C4, width: 2.5 },
          { i1: 2, v1: at(2) + off, i2: 56, v2: at(56) + off, color: UP, dash: true },
        ]}
        marks={lows.map((l, k) => ({ i: l.i, v: l.v, text: `低點 ${k + 1}`, color: C4, below: true }))}
      />
      <Legend items={[{ color: C4, label: '上升趨勢線（支撐）' }, { color: UP, label: '平行的通道上緣', dash: true }]} />
      <p className="mt-2 text-body-sm leading-6 text-ink-soft">至少要兩個低點才能畫線，第三個低點也碰到這條線，這條線才比較「被市場承認」。收盤明顯跌破趨勢線，代表原本的上升節奏被打破。</p>
    </Frame>
  );
}

// 指標的限制
function WhipsawLab() {
  return (
    <ChartLab
      title="動手試試"
      hint="盤整時，均線交叉會一直騙人"
      sliders={[{ key: 'n', label: '短均線', def: 5, min: 3, max: 10, unit: ' 日（長線＝4 倍）' }]}
      render={(v) => {
        const [a, b] = [v.n!, v.n! * 4];
        const ma = sma(closes(SIDE), a!);
        const mb = sma(closes(SIDE), b!);
        const marks = [];
        for (let i = 1; i < SIDE.length; i++) {
          if (ma[i - 1] == null || mb[i - 1] == null) continue;
          if (ma[i - 1]! <= mb[i - 1]! && ma[i]! > mb[i]!) marks.push({ i, v: SIDE[i]!.l, text: '買', color: UP, below: true });
          if (ma[i - 1]! >= mb[i - 1]! && ma[i]! < mb[i]!) marks.push({ i, v: SIDE[i]!.h, text: '賣', color: DOWN });
        }
        return { bars: SIDE, overlays: [{ values: ma, color: C1 }, { values: mb, color: C2 }], marks };
      }}
      legend={(v) => {
        const [a, b] = [v.n!, v.n! * 4];
        return [
          { color: C1, label: `${a} 日線` },
          { color: C2, label: `${b} 日線` },
        ];
      }}
      note={(v) => {
        const [a, b] = [v.n!, v.n! * 4];
        const ma = sma(closes(SIDE), a!);
        const mb = sma(closes(SIDE), b!);
        let n = 0;
        for (let i = 1; i < SIDE.length; i++) if (ma[i - 1] != null && mb[i - 1] != null && Math.sign(ma[i]! - mb[i]!) !== Math.sign(ma[i - 1]! - mb[i - 1]!)) n++;
        return `在來回盤整的走勢裡，${a} 日線和 ${b} 日線交叉了 ${n} 次。每次照訊號買賣，常常是買在相對高、賣在相對低，再加上手續費和稅，越做越虧。換成天數較長的均線，訊號變少，但也變得更慢。沒有一組參數在所有行情都好用。`;
      }}
    />
  );
}

function IndQuiz() {
  return (
    <ChoiceQuiz
      cols={1}
      items={[
        { q: 'KD 已經在 80 以上一個多星期了，股價還在創新高。比較好的理解是？', options: ['一定馬上要跌，趕快賣', '強勢股的高檔鈍化：超買不等於會跌', 'KD 壞掉了'], answer: 1, why: '趨勢很強時，KD、RSI 都會長時間停在高檔。指標要搭配趨勢與量價一起看。' },
        { q: '為什麼 MACD、均線的訊號，常常比股價轉折晚幾天？', options: ['因為它們是用過去的價格平均算出來的', '因為資料更新比較慢', '因為券商故意延遲'], answer: 0, why: '大部分技術指標都是用過去的價格計算，本質上是「落後指標」。' },
      ]}
    />
  );
}

export const TECH: Record<string, () => React.ReactNode> = {
  'case-candle': CaseCandle,
  'ma-lab': MaLab,
  'case-ma': CaseMa,
  'vol-quiz': VolQuiz,
  'case-volume': CaseVolume,
  'macd-pic': MacdPic,
  'case-macd': CaseMacd,
  'kd-pic': KdPic,
  'case-kd': CaseKd,
  'rsi-lab': RsiLab,
  'case-rsi': CaseRsi,
  'boll-lab': BollLab,
  'case-boll': CaseBoll,
  'case-sr': CaseSr,
  'trendline-pic': TrendlinePic,
  'whipsaw-lab': WhipsawLab,
  'ind-quiz': IndQuiz,
};

