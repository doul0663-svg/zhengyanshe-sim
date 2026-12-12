'use client';

import Link from 'next/link';
import { useState } from 'react';
import { supabase } from '@/lib/supabase/client';
import { BRAND, C1, C2, C3, Calc, CardGrid, ChoiceQuiz, Checklist, DOWN, Frame, MUTE, SeriesChart, Slider, Steps, UP, useSvgScale } from './kit';
import { CaseCustom, CaseSeries, f0, f1, f2, loadDaily, loadRows, pct, ymd } from './cases';
import { Compound } from './w-basics';

/** 第 8～10 級：由上而下選股、大師思維、心理與紀律。互動只留有實質意義的，真實案例為主。 */

// ───────── 第 8 級 ─────────
function TopdownSteps() {
  return (
    <Steps
      hint="範圍一層一層縮小"
      items={[
        { title: '大環境', desc: '利率、景氣、資金：現在是順風還是逆風？' },
        { title: '產業', desc: '哪些產業受惠、哪些受傷？' },
        { title: '個股', desc: '產業裡，誰的體質和價格比較合理？' },
      ]}
    />
  );
}

const THREE = [
  { code: '2603', name: '長榮（景氣循環）', color: C3 },
  { code: '2330', name: '台積電（成長）', color: BRAND },
  { code: '2412', name: '中華電（防禦）', color: C1 },
];
function CaseThree() {
  return (
    <CaseSeries
      k="three"
      hint="三種性格，最近一年都從 100 起算"
      load={() => Promise.all(THREE.map((s) => loadDaily(s.code, 250)))}
      build={(all) => {
        const base = all[1]!;
        if (base.dates.length < 20) return null;
        const series = all.map((d, i) => {
          const m = new Map(d.dates.map((x, j) => [x, d.bars[j]!.c]));
          const f = m.get(base.dates[0]!) ?? d.bars[0]!.c;
          return { name: THREE[i]!.name, color: THREE[i]!.color, values: base.dates.map((x) => (m.has(x) ? (m.get(x)! / f) * 100 : null)) };
        });
        // 一年內最大跌幅（從前高往下跌最多多少）
        const dd = series.map((s) => {
          let peak = 0;
          let worst = 0;
          s.values.forEach((v) => {
            if (v === null) return;
            peak = Math.max(peak, v);
            worst = Math.min(worst, (v / peak - 1) * 100);
          });
          return worst;
        });
        return {
          labels: base.dates.map(ymd),
          series,
          refs: [{ v: 100, color: MUTE }],
          caption: (
            <>
              這一年從高點往下最多跌了多少：{THREE.map((t, i) => `${t.name.split('（')[0]} ${f1(dd[i]!)}%`).join('、')}。景氣循環股起伏最大；防禦股走得最平穩，但漲幅也不一定大。挑股票之前，先知道它是哪一種性格，才知道該用什麼標準看它。
            </>
          ),
        };
      }}
    />
  );
}

type V = { code: string; pe: number | null; pb: number | null; dividend_yield: number | null };
async function pageAll<T>(mk: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>) {
  const out: T[] = [];
  for (let i = 0; i < 6; i++) {
    const { data, error } = await mk(i * 1000, i * 1000 + 999);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return out;
}
function Screener() {
  const [pe, setPe] = useState(15);
  const [yl, setYl] = useState(4);
  const [pb, setPb] = useState(2);
  return (
    <CaseCustom
      k="screener"
      hint="全部上市櫃股票・最新的本益比、淨值比、殖利率"
      load={async () => {
        const last = await loadRows<{ date: string }>('v-last', () => supabase.from('valuation_daily').select('date').eq('code', '2330').order('date', { ascending: false }).limit(1));
        const d = last[0]?.date ?? '';
        const [vals, names] = await Promise.all([
          pageAll<V>((a, b) => supabase.from('valuation_daily').select('code, pe, pb, dividend_yield').eq('date', d).order('code').range(a, b)),
          pageAll<{ stock_id: string; short_name: string; industry: string }>((a, b) => supabase.from('company_basic').select('stock_id, short_name, industry').order('stock_id').range(a, b)),
        ]);
        return { d, vals, names: new Map(names.map((n) => [n.stock_id, n])) };
      }}
      render={({ d, vals, names }) => {
        const hit = vals.filter((v) => v.pe !== null && v.pe > 0 && v.pe <= pe && (v.dividend_yield ?? 0) >= yl && v.pb !== null && v.pb <= pb && names.has(v.code));
        const top = [...hit].sort((a, b) => (b.dividend_yield ?? 0) - (a.dividend_yield ?? 0)).slice(0, 10);
        const ind = new Map<string, number>();
        hit.forEach((h) => {
          const k = names.get(h.code)?.industry ?? '其他';
          ind.set(k, (ind.get(k) ?? 0) + 1);
        });
        const topInd = [...ind.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
        return (
          <>
            <div className="space-y-2">
              <Slider label="本益比 ≤" value={pe} min={5} max={40} onChange={setPe} unit=" 倍" />
              <Slider label="殖利率 ≥" value={yl} min={0} max={10} step={0.5} onChange={setYl} unit="%" />
              <Slider label="淨值比 ≤" value={pb} min={0.5} max={5} step={0.1} onChange={setPb} unit=" 倍" />
            </div>
            <p className="mt-3 text-body-sm text-ink">
              {ymd(d)} 的 {f0(vals.length)} 檔裡，符合的有 <b className="num text-lg text-brand">{hit.length}</b> 檔
              {topInd.length > 0 && <span className="text-ink-soft">（最多的產業：{topInd.map(([k, n]) => `${k} ${n} 檔`).join('、')}）</span>}
            </p>
            {top.length > 0 && (
              <ol className="mt-2 grid gap-x-4 sm:grid-cols-2">
                {top.map((t) => (
                  <li key={t.code} className="flex items-baseline justify-between gap-2 border-b border-line-soft py-1.5 text-body-sm">
                    <Link href={`/stock/${t.code}`} className="min-w-0 truncate font-medium text-brand hover:underline">
                      {t.code} {names.get(t.code)?.short_name}
                    </Link>
                    <span className="num shrink-0 text-caption text-ink-soft">
                      本益比 {f1(t.pe!)}・殖利率 {f1(t.dividend_yield ?? 0)}%
                    </span>
                  </li>
                ))}
              </ol>
            )}
            <p className="mt-3 rounded-md bg-brand-soft/60 px-3 py-2 text-body-sm leading-7 text-ink">
              這只是「第二關：估值」的粗篩，依殖利率高低列前 10 檔，不是推薦。通過的股票，還要回頭檢查第一關（有沒有穩定賺錢、現金流）和「為什麼這麼便宜」——景氣循環股常在獲利高峰時看起來最便宜。試試看把條件放寬或收緊，數量變化有多大。
            </p>
          </>
        );
      }}
    />
  );
}

function CaseSnapshot() {
  return (
    <CaseCustom
      k="snapshot"
      hint="步驟一的起點：今天的大環境"
      link={{ href: '/macro', label: '打開總體經濟頁' }}
      load={async () => {
        const [tx, fl, ty, fx] = await Promise.all([
          loadDaily('TAIEX', 250),
          loadRows<{ date: string; net: number }>('flows-foreign', () => supabase.from('market_flows').select('date, net').eq('investor', 'foreign').order('date', { ascending: false }).limit(40)),
          loadRows<{ date: string; yield: number }>('ty10', () => supabase.from('treasury_yields').select('date, yield').eq('tenor', '10y').order('date', { ascending: false }).limit(25)),
          loadRows<{ date: string; close: number }>('usdtwd', () => supabase.from('commodity_daily').select('date, close').eq('symbol', 'usdtwd').order('date', { ascending: false }).limit(250)),
        ]);
        return { tx, fl, ty, fx };
      }}
      render={({ tx, fl, ty, fx }) => {
        const c = tx.bars.map((b) => b.c);
        const last = c.at(-1)!;
        const m20 = c.slice(-20).reduce((s, x) => s + x, 0) / 20;
        const m60 = c.slice(-60).reduce((s, x) => s + x, 0) / 60;
        const f20 = fl.slice(0, 20).reduce((s, r) => s + Number(r.net), 0) / 1e8;
        const y0 = Number(ty[0]?.yield ?? 0);
        const y20 = Number(ty.at(-1)?.yield ?? y0);
        const x0 = Number(fx[0]?.close ?? 0);
        const x20 = Number(fx[Math.min(20, fx.length - 1)]?.close ?? x0);
        const rows: [string, string, string, 'up' | 'down' | 'mute'][] = [
          ['加權指數', `${f0(last)} 點`, last > m60 ? '在季線（60 日均線）之上' : '在季線（60 日均線）之下', last > m60 ? 'up' : 'down'],
          ['大盤短線', last > m20 ? '月線之上' : '月線之下', `月線 ${f0(m20)} 點`, last > m20 ? 'up' : 'down'],
          ['外資近 20 日', `${f20 >= 0 ? '買超' : '賣超'} ${f0(Math.abs(f20))} 億`, '上市市場合計', f20 >= 0 ? 'up' : 'down'],
          ['美國 10 年債', `${f2(y0)}%`, `約一個月前 ${f2(y20)}%`, y0 > y20 ? 'down' : 'up'],
          ['美元兌新台幣', f2(x0), `約一個月前 ${f2(x20)}（${x0 < x20 ? '新台幣升值' : '新台幣貶值'}）`, x0 < x20 ? 'up' : 'down'],
        ];
        return (
          <>
            <dl className="divide-y divide-line-soft">
              {rows.map(([k, v, d, t]) => (
                <div key={k} className="grid grid-cols-[6.5rem_1fr] gap-x-3 py-2 text-body-sm sm:grid-cols-[7rem_9rem_1fr]">
                  <dt className="text-ink-soft">{k}</dt>
                  <dd className={`num font-bold ${t === 'up' ? 'text-up' : t === 'down' ? 'text-down' : 'text-ink'}`}>{v}</dd>
                  <dd className="col-span-2 text-caption text-ink-mute sm:col-span-1 sm:text-body-sm">{d}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 rounded-md bg-brand-soft/60 px-3 py-2 text-body-sm leading-7 text-ink">紅色是對股市偏順風、綠色偏逆風（利率上升、新台幣貶值通常被視為逆風）。這只是起點：寫下你對每一項的解讀，再進到步驟二的產業。</p>
          </>
        );
      }}
    />
  );
}

// ───────── 第 9 級 ─────────
function CaseMrMarket() {
  return (
    <CaseCustom
      k="mrmarket"
      hint="台積電・公司獲利 vs 股價"
      link={{ href: '/stock/2330', label: '看台積電的頁面' }}
      load={() => Promise.all([loadDaily('2330', 250), loadRows<{ year_quarter: string; eps: number }>('eps-2330', () => supabase.from('eps_quarterly').select('year_quarter, eps').eq('code', '2330').order('year_quarter'))])}
      render={([d, eps]) => {
        let hi = 0;
        let lo = 0;
        d.bars.forEach((b, i) => {
          if (b.c > d.bars[hi]!.c) hi = i;
          if (b.c < d.bars[lo]!.c) lo = i;
        });
        const e = eps.slice(-4);
        return (
          <>
            <SeriesChart labels={d.dates.map(ymd)} series={[{ name: '收盤價', color: BRAND, values: d.bars.map((b) => b.c) }]} digits={0} height={140} marks={[{ i: hi, text: '最高', color: UP }, { i: lo, text: '最低', color: DOWN }]} />
            {e.length > 0 && <p className="mt-2 text-body-sm text-ink-soft">同期間的單季 EPS：{e.map((x) => `${x.year_quarter.replace('Q', ' 第')}季 ${f2(Number(x.eps))} 元`).join('、')}</p>}
            <p className="mt-3 rounded-md bg-brand-soft/60 px-3 py-2 text-body-sm leading-7 text-ink">
              這一年，台積電股價最低 {f0(d.bars[lo]!.c)} 元（{ymd(d.dates[lo]!)}）、最高 {f0(d.bars[hi]!.c)} 元（{ymd(d.dates[hi]!)}），差了 {f0((d.bars[hi]!.c / d.bars[lo]!.c - 1) * 100)}%。公司本身一年內不會變化這麼大，變的是「市場先生」每天報給你的價格和情緒。葛拉漢的意思是：他報的價你可以利用，但不必被他牽著走。
            </p>
          </>
        );
      }}
    />
  );
}

function SafetyCalc() {
  return (
    <Calc
      hint="估的價值不會準，所以要留緩衝"
      fields={[
        { key: 'v', label: '你估的價值', def: 100, min: 10, max: 500, step: 1, unit: '元' },
        { key: 'p', label: '現在股價', def: 80, min: 10, max: 500, step: 1, unit: '元' },
        { key: 'err', label: '你可能估錯', def: 20, min: 0, max: 50, step: 5, unit: '%' },
      ]}
      compute={(v) => {
        const m = (1 - v.p! / v.v!) * 100;
        const worst = v.v! * (1 - v.err! / 100);
        return [
          { label: '安全邊際', value: `${f0(m)}%`, tone: m > 0 ? 'up' : 'down' },
          { label: '估錯時的價值', value: `${f0(worst)} 元` },
          { label: '估錯了還會不會虧', value: worst >= v.p! ? '還在安全範圍內' : `會，差 ${f0(v.p! - worst)} 元`, tone: worst >= v.p! ? 'brand' : 'warn', big: true },
        ];
      }}
      note={(v) => `安全邊際要大於你可能估錯的幅度，才真的「安全」。你估錯 ${v.err}% 時，股價要在 ${f0(v.v! * (1 - v.err! / 100))} 元以下才不會虧。`}
    />
  );
}

function MoatCards() {
  return (
    <CardGrid
      hint="常被提到的護城河"
      items={[
        { icon: '🏷️', title: '品牌', desc: '消費者願意為它多付錢。' },
        { icon: '🔒', title: '轉換成本', desc: '客戶要換掉它，又麻煩又貴。' },
        { icon: '🕸️', title: '網路效應', desc: '用的人越多，越好用。' },
        { icon: '🏭', title: '成本與規模', desc: '別人做不到這麼便宜。' },
      ]}
    />
  );
}

function InvertList() {
  return (
    <Checklist
      title="動手試試"
      hint="反過來想：哪些事你做過？"
      items={['借錢買股票', '只聽別人報明牌就買', '買之前沒看過財報或營收', '大部分的錢押在同一檔', '虧損時一直往下攤平', '沒想過要虧多少才認賠']}
      result={(n) => (n === 0 ? '一項都沒有，很好。把這張清單留著，每次下單前看一眼。' : n <= 2 ? '有幾項要小心。蒙格的方法是：先避開會讓你大虧的事，比找到大賺的方法更重要。' : '好幾項都中了。先把這些「一定會失敗的做法」一項一項戒掉，再談怎麼賺錢。')}
    />
  );
}

function LynchCards() {
  return (
    <CardGrid
      hint="林區把公司分成六種，各有不同的看法"
      items={[
        { icon: '🐢', title: '緩慢成長股', desc: '大型成熟，成長和經濟差不多，常靠股利。' },
        { icon: '🧱', title: '穩定成長股', desc: '大型績優，成長穩定但不快。' },
        { icon: '🚀', title: '快速成長股', desc: '小而積極、成長快，報酬與風險都大。' },
        { icon: '🔁', title: '景氣循環股', desc: '獲利隨景氣大起大落，時機最重要。' },
        { icon: '🩹', title: '轉機股', desc: '陷入困境、可能復甦的公司。' },
        { icon: '🏞️', title: '資產股', desc: '擁有被市場忽略的有價資產。' },
      ]}
    />
  );
}

function PegCalc() {
  return (
    <Calc
      hint="PEG ＝ 本益比 ÷ 盈餘成長率"
      fields={[
        { key: 'a', label: 'A 本益比', def: 30, min: 3, max: 80, step: 1, unit: '倍' },
        { key: 'ga', label: 'A 年成長', def: 30, min: 1, max: 60, step: 1, unit: '%' },
        { key: 'b', label: 'B 本益比', def: 15, min: 3, max: 80, step: 1, unit: '倍' },
        { key: 'gb', label: 'B 年成長', def: 5, min: 1, max: 60, step: 1, unit: '%' },
      ]}
      compute={(v) => [
        { label: 'A 的 PEG', value: f2(v.a! / v.ga!), tone: v.a! / v.ga! <= v.b! / v.gb! ? 'brand' : undefined },
        { label: 'B 的 PEG', value: f2(v.b! / v.gb!), tone: v.b! / v.gb! < v.a! / v.ga! ? 'brand' : undefined },
      ]}
      note={(v) => (v.a! > v.b! && v.a! / v.ga! < v.b! / v.gb! ? '只看本益比，B 比較便宜；把成長算進去，A 的 PEG 反而比較低。前提是 A 的成長真的撐得住。' : 'PEG 越低，代表用比較少的本益比買到成長。成長率是預估的，估錯就不準。')}
    />
  );
}

function FisherCards() {
  return (
    <CardGrid
      title="圖解"
      hint="閒聊法：從公司周圍的人打聽"
      cols={2}
      items={[
        { icon: '🛒', title: '客戶', desc: '產品好不好用？會不會換掉？' },
        { icon: '📦', title: '供應商', desc: '訂單在變多還是變少？付款準不準時？' },
        { icon: '⚔️', title: '競爭對手', desc: '對手最怕它哪一點？' },
        { icon: '👔', title: '前員工', desc: '管理階層誠不誠實？公司文化如何？' },
      ]}
    />
  );
}

function EggPic() {
  const pts = [
    { a: 290, name: 'A1 修正', d: '低檔、量小' },
    { a: 345, name: 'A2 相隨', d: '開始上漲' },
    { a: 50, name: 'A3 過熱', d: '量大、狂熱' },
    { a: 130, name: 'B1 修正', d: '開始下跌' },
    { a: 195, name: 'B2 相隨', d: '越跌越多人賣' },
    { a: 250, name: 'B3 過熱', d: '恐慌賣出' },
  ];
  const [box, s] = useSvgScale(600);
  const tight = s > 1.4; // 手機：圖裡只留代號，說明移到圖下
  const cx = 300;
  const cy = 120;
  const rx = 115;
  const ry = 90;
  const p = (deg: number, k = 1) => {
    const r = (deg * Math.PI) / 180;
    return [cx + Math.cos(r) * rx * k, cy - Math.sin(r) * ry * k] as const;
  };
  return (
    <Frame title="圖解" hint="科斯托蘭尼的雞蛋：右半邊漲、左半邊跌">
      <div ref={box}>
      {/* 手機：只取蛋的部分放大，上下兩句改成圖外的文字 */}
      <svg viewBox={tight ? '110 -4 380 256' : '0 -6 600 272'} className="block w-full" role="img" aria-label="雞蛋理論">
        <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke="rgb(var(--line-strong))" strokeWidth={2.5} />
        {pts.map((q) => {
          const [x, y] = p(q.a);
          const [tx, ty] = p(q.a, tight ? 1.32 : 1.42);
          const up = q.name.startsWith('A');
          const fs = tight ? 12 * s * (380 / 600) : 12;
          return (
            <g key={q.name}>
              <circle cx={x} cy={y} r={5} fill={up ? UP : DOWN} />
              <text x={tx} y={tight ? ty + fs * 0.35 : ty - 2} textAnchor="middle" className="font-bold" style={{ fill: up ? UP : DOWN, fontSize: fs }}>
                {tight ? q.name.slice(0, 2) : q.name}
              </text>
              {!tight && (
                <text x={tx} y={ty + 13} textAnchor="middle" style={{ fill: 'rgb(var(--ink-soft))', fontSize: 11 }}>
                  {q.d}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      </div>
      <div className="mt-2 space-y-2 text-body-sm leading-6">
        <p>
          <b className="text-up">頂點</b>：大家都很樂觀 → 適合賣
          <br />
          <b className="text-down">底部</b>：大家都在恐慌 → 適合買
        </p>
        {tight && (
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1">
            {pts.map((q) => (
              <div key={q.name} className="flex gap-1.5">
                <dt className={`shrink-0 font-bold ${q.name.startsWith('A') ? 'text-up' : 'text-down'}`}>{q.name}</dt>
                <dd className="text-ink-soft">{q.d}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      <p className="mt-1 text-body-sm leading-6 text-ink-soft">從底部（A1）往右上走是上漲，到頂點（A3）後往左下是下跌（B1～B3），再回到底部。他的建議是做「逆向」的那一方：在 B3 恐慌時買，在 A3 狂熱時賣。</p>
    </Frame>
  );
}

function CaseDrawdown() {
  return (
    <CaseCustom
      k="drawdown"
      hint="加權指數・這一年最悲觀的時候"
      link={{ href: '/', label: '看大盤' }}
      load={() => loadDaily('TAIEX', 250)}
      render={(d) => {
        const c = d.bars.map((b) => b.c);
        let peak = 0;
        let best = { dd: 0, p: 0, t: 0 };
        c.forEach((v, i) => {
          if (v > c[peak]!) peak = i;
          const dd = (v / c[peak]! - 1) * 100;
          if (dd < best.dd) best = { dd, p: peak, t: i };
        });
        const after = (c.at(-1)! / c[best.t]! - 1) * 100;
        return (
          <>
            <SeriesChart
              labels={d.dates.map(ymd)}
              series={[{ name: '加權指數', color: BRAND, values: c }]}
              digits={0}
              height={140}
              marks={[
                { i: best.p, text: '前高', color: UP },
                { i: best.t, text: '最低點', color: DOWN },
              ]}
            />
            <p className="mt-3 rounded-md bg-brand-soft/60 px-3 py-2 text-body-sm leading-7 text-ink">
              這一年最大的一段下跌：從 {ymd(d.dates[best.p]!)} 的 {f0(c[best.p]!)} 點，跌到 {ymd(d.dates[best.t]!)} 的 {f0(c[best.t]!)} 點（{pct(best.dd)}）。從那個最低點到最新收盤，變動 {pct(after)}。回頭看很清楚，但在最低點那幾天，新聞和身邊的人通常都很悲觀——坦伯頓說的「極度悲觀」，身在其中時並不好受。
            </p>
          </>
        );
      }}
    />
  );
}

function Pendulum() {
  const [s, setS] = useState(50);
  const ang = ((s - 50) / 50) * 50;
  const r = (ang * Math.PI) / 180;
  const x = 300 + Math.sin(r) * 120;
  const y = 25 + Math.cos(r) * 120;
  const label = s < 20 ? '極度恐懼' : s < 40 ? '悲觀' : s <= 60 ? '中性' : s <= 80 ? '樂觀' : '極度貪婪';
  const tip = s < 20 ? '大家只看到風險，價格可能已經低於價值。馬克斯會說：這時候「不買」反而是風險。' : s > 80 ? '大家只看到機會，覺得風險不存在。這時候價格最容易高估，真正的風險最高。' : '鐘擺大部分時間都在往某一邊盪的途中，很少停在正中間。';
  return (
    <Frame title="動手試試" hint="拉動市場情緒，看鐘擺盪到哪裡">
      {/* 只取畫面中間有東西的 300 寬，手機上鐘擺與字都放大一倍；電腦上限制寬度不會過大 */}
      <svg viewBox="150 0 300 175" className="mx-auto block w-full max-w-[380px]" role="img" aria-label="市場情緒鐘擺">
        <path d="M 210 120 A 130 130 0 0 0 390 120" fill="none" stroke="rgb(var(--line))" strokeDasharray="4 4" />
        <text x={185} y={140} textAnchor="middle" className="text-[13px] font-bold" style={{ fill: DOWN }}>
          恐懼
        </text>
        <text x={415} y={140} textAnchor="middle" className="text-[13px] font-bold" style={{ fill: UP }}>
          貪婪
        </text>
        <line x1={300} y1={25} x2={x} y2={y} stroke="rgb(var(--ink))" strokeWidth={2} />
        <circle cx={300} cy={25} r={4} fill="rgb(var(--ink))" />
        <circle cx={x} cy={y} r={14} fill={s < 40 ? DOWN : s > 60 ? UP : C2} />
      </svg>
      <Slider label="市場情緒" value={s} min={0} max={100} onChange={setS} />
      <p className="mt-2 text-body-sm leading-6 text-ink">
        <b>{label}</b>：{tip}
      </p>
    </Frame>
  );
}

// ───────── 第 10 級 ─────────
function BiasQuiz() {
  return (
    <ChoiceQuiz
      cols={1}
      items={[
        { q: '小明 100 元買的股票跌到 70 元，他說：「等回到 100 元我就賣。」', options: ['定錨效應', '過度自信', '從眾'], answer: 0, why: '被自己的成本價綁住。股價不知道你的成本，該問的是「現在這個價格，我還會買嗎？」' },
        { q: '小華買了某股後，只追蹤看好它的粉專，看到利空就滑過去。', options: ['損失趨避', '確認偏誤', '定錨效應'], answer: 1, why: '只接收支持自己的資訊。可以刻意去找反方意見，寫下「我可能錯在哪」。' },
        { q: '小美連賺三次後，決定借錢加大部位。', options: ['過度自信', '從眾', '確認偏誤'], answer: 0, why: '幾次成功可能只是運氣或剛好遇到多頭。部位放大後，一次失誤就可能抹掉之前的獲利。' },
        { q: '小強的股票賺 5% 就趕快賣，虧 30% 卻一直抱著說「沒賣就沒賠」。', options: ['損失趨避', '過度自信', '定錨效應'], answer: 0, why: '虧損的痛比獲利的快樂強烈，所以人常常「賺小賠大」。事先定好停損，能減少這種情況。' },
      ]}
    />
  );
}

function ScamQuiz() {
  return (
    <ChoiceQuiz
      cols={1}
      items={[
        { q: '臉書廣告上，知名投資人邀你加 LINE 群組，說「免費帶你飆股」。', options: ['可能是詐騙', '看起來沒問題'], answer: 0, why: '假冒名人的投資廣告是最常見的手法。真的名人不會用私人群組免費帶你買股票。' },
        { q: '「助理」請你下載一個 APP，帳面獲利 200%，但要出金時被要求先繳「保證金」。', options: ['可能是詐騙', '看起來沒問題'], answer: 0, why: '不明 APP 的數字可以隨便顯示；要求「先繳錢才能領錢」幾乎都是詐騙。' },
        { q: '你在合法券商的 APP 下單買 0050，錢從自己的交割帳戶扣款。', options: ['可能是詐騙', '看起來沒問題'], answer: 1, why: '透過合法券商、錢進出自己的交割帳戶，是正常的交易流程。' },
        { q: '對方說有內線消息，保證一個月賺 30%，要你匯款到個人帳戶。', options: ['可能是詐騙', '看起來沒問題'], answer: 0, why: '保證獲利、內線、匯到個人帳戶，三個都是警訊。有疑慮可以撥 165 反詐騙專線。' },
      ]}
    />
  );
}

function PositionCalc() {
  return (
    <Calc
      hint="先決定最多虧多少，再算能買多少"
      fields={[
        { key: 'cap', label: '總資金', def: 30, min: 5, max: 500, step: 5, unit: '萬' },
        { key: 'risk', label: '單筆最多虧', def: 1, min: 0.5, max: 5, step: 0.5, unit: '%' },
        { key: 'p', label: '買進價', def: 50, min: 5, max: 1000, step: 1, unit: '元' },
        { key: 'stop', label: '停損價', def: 45, min: 1, max: 999, step: 0.5, unit: '元' },
      ]}
      compute={(v) => {
        const loss = v.cap! * 10000 * (v.risk! / 100);
        const per = v.p! - v.stop!;
        if (per <= 0) return [{ label: '停損價要低於買進價', value: '—', tone: 'warn', big: true }];
        const sh = Math.floor(loss / per);
        const amt = sh * v.p!;
        return [
          { label: '最多虧', value: `${f0(loss)} 元`, tone: 'down' },
          { label: '每股最多虧', value: `${f2(per)} 元` },
          { label: '可以買', value: `${f0(sh)} 股（約 ${f1(sh / 1000)} 張）`, tone: 'brand', big: true },
          { label: '要花', value: `${f0(amt)} 元`, tone: amt > v.cap! * 10000 ? 'warn' : undefined },
          { label: '占總資金', value: `${f0((amt / (v.cap! * 10000)) * 100)}%`, tone: amt > v.cap! * 10000 ? 'warn' : undefined },
        ];
      }}
      note={(v) => {
        const per = v.p! - v.stop!;
        if (per <= 0) return '停損價要設在買進價下面。';
        const amt = Math.floor((v.cap! * 10000 * (v.risk! / 100)) / per) * v.p!;
        return amt > v.cap! * 10000 ? '算出來要花的錢比總資金還多：停損設得太近了，很容易被正常波動洗出場。把停損拉遠一點，能買的就會變少。' : '試試看把停損拉近或拉遠：停損越遠，能買的越少；但不管怎麼設，碰到停損時虧的都是同一個金額。';
      }}
    />
  );
}

function JournalCard() {
  return (
    <Frame title="圖解" hint="一張交易紀錄卡長這樣（可以照抄到筆記本）">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-line bg-paper/60 p-3 text-body-sm leading-7">
          <p className="mb-1 font-bold text-ink">買進前寫</p>
          <p>📅 日期：2026 12/9　🏷️ 標的：某檔股票</p>
          <p>💡 理由：月營收連 3 個月年增、站上季線</p>
          <p>🛑 停損：跌破 45 元（約 −10%）</p>
          <p>🎯 預計：營收轉弱或跌破季線就出場</p>
          <p>😶 心情：有點怕錯過（FOMO）</p>
        </div>
        <div className="rounded-lg border border-line bg-paper/60 p-3 text-body-sm leading-7">
          <p className="mb-1 font-bold text-ink">賣出後寫</p>
          <p>📅 日期：2026 12/30　結果：−6%</p>
          <p>✅ 做對的：照停損規則出場，沒有拗單</p>
          <p>❌ 做錯的：因為怕錯過，買在連漲五天之後</p>
          <p className="font-medium text-brand">📌 下次：連續大漲後先等拉回再看</p>
        </div>
      </div>
      <p className="mt-2 text-body-sm leading-6 text-ink-soft">重點是「心情」和「下次」兩欄：累積十幾筆之後回頭看，你會發現自己最常犯的錯，往往是同一個。</p>
    </Frame>
  );
}

function Compass() {
  const [t, setT] = useState(3);
  const [h, setH] = useState(2);
  const [r, setR] = useState(3);
  const paths = [
    { name: '指數化與長期配置', why: '花的時間最少、適合長期，波動跟著整體市場。', score: (6 - h) * 2 + t * 1.5 - Math.abs(r - 3) },
    { name: '價值投資', why: '要花時間研究財報、要等得住，適合中長期。', score: h * 1.5 + t * 1.5 + (r >= 3 ? 1 : 0) },
    { name: '趨勢與技術交易', why: '要常看盤、嚴守停損，時間短、波動大。', score: h * 1.5 + (6 - t) * 2 + r * 0.8 },
    { name: '總經與資產輪動', why: '要關心利率與景氣，時間中等、看大方向。', score: h * 1.2 + 3 + (t === 3 ? 2 : 0) },
  ].sort((a, b) => b.score - a.score);
  const L = ['', '很短', '短', '中等', '長', '很長'];
  return (
    <Frame title="動手試試" hint="沒有標準答案，只是一個起點">
      <div className="space-y-2">
        <Slider label="打算放多久" value={t} min={1} max={5} onChange={setT} unit={`（${L[t]}）`} />
        <Slider label="能花多少時間研究" value={h} min={1} max={5} onChange={setH} unit={`（${['', '很少', '少', '中等', '多', '很多'][h]}）`} />
        <Slider label="能承受的波動" value={r} min={1} max={5} onChange={setR} unit={`（${['', '很小', '小', '中等', '大', '很大'][r]}）`} />
      </div>
      <ol className="mt-3 space-y-1.5">
        {paths.slice(0, 2).map((p, i) => (
          <li key={p.name} className={`rounded-md border px-3 py-2 text-body-sm leading-6 ${i === 0 ? 'border-brand bg-brand-soft' : 'border-line-soft'}`}>
            <b className="text-ink">{i === 0 ? '可以先試：' : '也可以看看：'}{p.name}</b>　<span className="text-ink-soft">{p.why}</span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-caption leading-5 text-ink-mute">這只是幫你開始思考的小工具，不是測驗結果。走一段時間覺得不適合，換一條路也完全沒關係。</p>
    </Frame>
  );
}

export const LATER: Record<string, () => React.ReactNode> = {
  'topdown-steps': TopdownSteps,
  'case-three': CaseThree,
  screener: Screener,
  'case-snapshot': CaseSnapshot,
  'case-mrmarket': CaseMrMarket,
  'safety-calc': SafetyCalc,
  'moat-cards': MoatCards,
  compound2: Compound,
  'invert-list': InvertList,
  'lynch-cards': LynchCards,
  'peg-calc': PegCalc,
  'fisher-cards': FisherCards,
  'egg-pic': EggPic,
  'case-drawdown': CaseDrawdown,
  pendulum: Pendulum,
  'bias-quiz': BiasQuiz,
  'scam-quiz': ScamQuiz,
  'position-calc': PositionCalc,
  'journal-card': JournalCard,
  compass: Compass,
};

