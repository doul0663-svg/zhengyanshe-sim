'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase/client';
import { BRAND, C1, C2, C3, C4, Calc, Frame, Gauge, MUTE, SeriesChart, Slider, WARN, useSvgScale } from './kit';
import { CaseCustom, CaseSeries, f0, f1, f2, loadDaily, loadRows, pct, ymd } from './cases';

/** 第 7 級：總體經濟。真實案例讀美國勞工統計局、聯準會、美國財政部、期交所的資料（網站每天更新）。 */

type MS = { series_key: string; ref: string; value: number };
const loadMacro = () => loadRows<MS>('macro', () => supabase.from('macro_series').select('series_key, ref, value').order('ref').limit(1000));
const ym = (r: string) => `${r.slice(0, 4)} ${Number(r.slice(5, 7))}月`;

// 利率
function RateCalc() {
  return (
    <Calc
      hint="利率越高，股票的「合理價格」越低（簡化示意）"
      fields={[
        { key: 'r', label: '公債殖利率', def: 4, min: 0.5, max: 8, step: 0.25, unit: '%' },
        { key: 'prem', label: '股票要多賺', def: 3, min: 1, max: 8, step: 0.5, unit: '%' },
        { key: 'eps', label: '公司每年 EPS', def: 10, min: 1, max: 50, step: 1, unit: '元' },
      ]}
      compute={(v) => {
        const req = v.r! + v.prem!;
        return [
          { label: '投資人要求的報酬', value: `${f2(req)}%` },
          { label: '對應的本益比', value: `${f1(100 / req)} 倍` },
          { label: '「合理」股價', value: `${f0((v.eps! * 100) / req)} 元`, tone: 'brand', big: true },
        ];
      }}
      note={(v) => `公債殖利率從 ${v.r}% 升到 ${v.r! + 1}%，同樣每年賺 ${v.eps} 元的公司，合理股價會從 ${f0((v.eps! * 100) / (v.r! + v.prem!))} 元降到 ${f0((v.eps! * 100) / (v.r! + 1 + v.prem!))} 元。這是假設公司獲利不成長的簡化算法，但方向是對的：利率上升，股票的評價會受壓。`}
    />
  );
}

function CaseFomc() {
  return (
    <CaseSeries
      k="fomc"
      hint="聯準會・每次 FOMC 會議後的政策利率（上限）"
      link={{ href: '/macro?tab=us', label: '看美國經濟數據' }}
      load={loadMacro}
      build={(rows) => {
        const f = rows.filter((r) => r.series_key === 'fomc').slice(-16);
        if (f.length < 3) return null;
        const last = f.at(-1)!;
        let chg = -1;
        for (let i = f.length - 1; i > 0; i--) if (Number(f[i]!.value) !== Number(f[i - 1]!.value)) {
          chg = i;
          break;
        }
        return {
          labels: f.map((r) => ymd(r.ref)),
          series: [{ name: '政策利率', color: C3, values: f.map((r) => Number(r.value)) }],
          unit: '%',
          digits: 2,
          marks: chg >= 0 ? [{ i: chg, text: Number(f[chg]!.value) > Number(f[chg - 1]!.value) ? '升息' : '降息', color: WARN }] : [],
          caption: (
            <>
              最近一次 FOMC 會議是 {ymd(last.ref)}，利率上限 {f2(Number(last.value))}%。{chg >= 0 && `上一次調整是 ${ymd(f[chg]!.ref)}，從 ${f2(Number(f[chg - 1]!.value))}% ${Number(f[chg]!.value) > Number(f[chg - 1]!.value) ? '升' : '降'}到 ${f2(Number(f[chg]!.value))}%。`}FOMC 一年開 8 次會，市場在意的常常是「和預期一不一樣」。
            </>
          ),
        };
      }}
    />
  );
}

// 殖利率曲線
const TENORS = ['1m', '3m', '6m', '1y', '2y', '3y', '5y', '7y', '10y', '20y', '30y'];
const TNAME: Record<string, string> = { '1m': '1月', '3m': '3月', '6m': '6月', '1y': '1年', '2y': '2年', '3y': '3年', '5y': '5年', '7y': '7年', '10y': '10年', '20y': '20年', '30y': '30年' };
type TY = { date: string; tenor: string; yield: number };
function CaseCurve() {
  return (
    <CaseCustom
      k="curve"
      hint="美國財政部・公債殖利率曲線"
      link={{ href: '/macro?tab=us', label: '看公債殖利率' }}
      load={async () => {
        const last = await loadRows<{ date: string }>('ty-last', () => supabase.from('treasury_yields').select('date').order('date', { ascending: false }).limit(1));
        const d = last[0]?.date ?? '';
        const y1 = new Date(`${d}T00:00:00Z`);
        y1.setUTCFullYear(y1.getUTCFullYear() - 1);
        const ago = await loadRows<{ date: string }>(`ty-ago-${d}`, () => supabase.from('treasury_yields').select('date').lte('date', y1.toISOString().slice(0, 10)).order('date', { ascending: false }).limit(1));
        const d2 = ago[0]?.date ?? d;
        const rows = await loadRows<TY>(`ty-${d}-${d2}`, () => supabase.from('treasury_yields').select('date, tenor, yield').in('date', [d, d2]));
        const spread = await loadRows<TY>('ty-spread', () => supabase.from('treasury_yields').select('date, tenor, yield').in('tenor', ['2y', '10y']).order('date', { ascending: false }).limit(1000));
        return { d, d2, rows, spread };
      }}
      render={({ d, d2, rows, spread }) => {
        const curve = (date: string) => TENORS.map((t) => rows.find((r) => r.date === date && r.tenor === t)?.yield ?? null).map((x) => (x === null ? null : Number(x)));
        const now = curve(d);
        const then = curve(d2);
        const by = new Map<string, { y2?: number; y10?: number }>();
        spread.forEach((r) => {
          const o = by.get(r.date) ?? {};
          if (r.tenor === '2y') o.y2 = Number(r.yield);
          else o.y10 = Number(r.yield);
          by.set(r.date, o);
        });
        const sp = [...by.entries()].filter(([, o]) => o.y2 !== undefined && o.y10 !== undefined).sort((a, b) => a[0].localeCompare(b[0]));
        const spv = sp.map(([, o]) => o.y10! - o.y2!);
        const inv = spv.filter((x) => x < 0).length;
        const i3 = TENORS.indexOf('3m');
        const i10 = TENORS.indexOf('10y');
        return (
          <>
            <p className="mb-1 text-body-sm font-bold text-ink">曲線：橫軸是借多久，縱軸是利率</p>
            <SeriesChart labels={TENORS.map((t) => TNAME[t]!)} series={[{ name: ymd(d), color: BRAND, values: now }, { name: `一年前（${ymd(d2)}）`, color: MUTE, values: then }]} unit="%" digits={2} height={150} />
            <p className="mb-1 mt-4 text-body-sm font-bold text-ink">10 年減 2 年的利差（低於 0 就是倒掛）</p>
            <SeriesChart labels={sp.map(([x]) => ymd(x))} series={[{ name: '10年－2年', color: C4, values: spv }]} refs={[{ v: 0, label: '0：倒掛分界', color: WARN }]} unit="%" digits={2} height={130} />
            <p className="mt-3 rounded-md bg-brand-soft/60 px-3 py-2 text-body-sm leading-7 text-ink">
              {ymd(d)}：3 個月期 {f2(now[i3] ?? 0)}%、10 年期 {f2(now[i10] ?? 0)}%，10 年減 2 年利差 {f2(spv.at(-1) ?? 0)} 個百分點。這段資料裡有 {inv} 天是倒掛（利差小於 0）。{(now[i10] ?? 0) > (now[i3] ?? 0) ? '目前長天期利率比短天期高，曲線是正常的「往右上」形狀。' : '目前短天期利率比長天期還高，曲線是倒掛的。'}
            </p>
          </>
        );
      }}
    />
  );
}

// 通膨
function InflationCalc() {
  return (
    <Calc
      hint="通膨會慢慢吃掉現金的購買力"
      fields={[
        { key: 'm', label: '現在有', def: 100, min: 10, max: 1000, step: 10, unit: '萬' },
        { key: 'i', label: '每年通膨', def: 3, min: 0, max: 10, step: 0.5, unit: '%' },
        { key: 'y', label: '經過幾年', def: 10, min: 1, max: 40, step: 1, unit: '年' },
      ]}
      compute={(v) => {
        const real = v.m! / (1 + v.i! / 100) ** v.y!;
        return [
          { label: `${v.y} 年後的購買力`, value: `${f1(real)} 萬`, tone: 'down', big: true },
          { label: '縮水', value: `${f1((1 - real / v.m!) * 100)}%`, tone: 'down' },
        ];
      }}
      note={(v) => `每年 ${v.i}% 的通膨，${v.y} 年後 ${v.m} 萬只能買到現在 ${f1(v.m! / (1 + v.i! / 100) ** v.y!)} 萬的東西。這也是很多人不把錢全部放現金的原因。`}
    />
  );
}

function CaseCpi() {
  return (
    <CaseSeries
      k="cpi"
      hint="美國勞工統計局・CPI 年增率"
      link={{ href: '/macro?tab=us', label: '看美國經濟數據' }}
      load={loadMacro}
      build={(rows) => {
        const a = rows.filter((r) => r.series_key === 'cpi_yoy');
        const b = new Map(rows.filter((r) => r.series_key === 'cpi_core').map((r) => [r.ref, Number(r.value)]));
        if (a.length < 6) return null;
        const last = a.at(-1)!;
        return {
          labels: a.map((r) => ym(r.ref)),
          series: [
            { name: 'CPI 年增率', color: C1, values: a.map((r) => Number(r.value)) },
            { name: '核心 CPI 年增率', color: C3, values: a.map((r) => b.get(r.ref) ?? null) },
          ],
          refs: [{ v: 2, label: '聯準會目標 2%', color: BRAND }],
          unit: '%',
          caption: (
            <>
              最新一筆（{ym(last.ref)}）CPI 年增率 {f1(Number(last.value))}%{b.get(last.ref) !== undefined && `、核心 CPI ${f1(b.get(last.ref)!)}%`}。核心 CPI 扣掉了波動大的食物和能源，比較能看出物價的「底子」。離 2% 目標越遠，聯準會越不容易降息。
            </>
          ),
        };
      }}
    />
  );
}

// 就業
function CaseJobs() {
  return (
    <CaseCustom
      k="jobs"
      hint="美國勞工統計局・非農就業與失業率"
      link={{ href: '/macro?tab=us', label: '看美國經濟數據' }}
      load={loadMacro}
      render={(rows) => {
        const n = rows.filter((r) => r.series_key === 'nfp').slice(-24);
        const u = new Map(rows.filter((r) => r.series_key === 'unrate').map((r) => [r.ref, Number(r.value)]));
        if (n.length < 6) return <p className="text-body-sm text-ink-mute">資料不足。</p>;
        const last = n.at(-1)!;
        const avg = n.slice(-6).reduce((s, r) => s + Number(r.value), 0) / Math.min(6, n.length);
        return (
          <>
            <p className="mb-1 text-body-sm font-bold text-ink">非農就業：每個月增加多少工作（千人）</p>
            <SeriesChart labels={n.map((r) => ym(r.ref))} series={[{ name: '非農就業', values: n.map((r) => Number(r.value)) }]} kind="bar" signColor digits={0} height={130} />
            <p className="mb-1 mt-3 text-body-sm font-bold text-ink">失業率（%）</p>
            <SeriesChart labels={n.map((r) => ym(r.ref))} series={[{ name: '失業率', color: C2, values: n.map((r) => u.get(r.ref) ?? null) }]} unit="%" height={110} />
            <p className="mt-3 rounded-md bg-brand-soft/60 px-3 py-2 text-body-sm leading-7 text-ink">
              最新一筆（{ym(last.ref)}）非農就業 {Number(last.value) >= 0 ? '增加' : '減少'} {f0(Math.abs(Number(last.value)))} 千人{u.get(last.ref) !== undefined && `、失業率 ${f1(u.get(last.ref)!)}%`}；最近 6 個月平均每月 {f0(avg)} 千人。就業太好，市場可能擔心不降息；就業太差，又擔心經濟衰退——所以同一個數字，在不同時候的反應可能相反。
            </p>
          </>
        );
      }}
    />
  );
}

// 景氣燈號、PMI
const LIGHTS = [
  { to: 16.5, color: '#3b82f6', label: '藍燈' },
  { to: 22.5, color: '#7dd3fc', label: '黃藍燈' },
  { to: 31.5, color: '#22c55e', label: '綠燈' },
  { to: 37.5, color: '#facc15', label: '黃紅燈' },
  { to: 45, color: '#ef4444', label: '紅燈' },
];
function LightGauge() {
  const [s, setS] = useState(27);
  const [p, setP] = useState(52);
  const light = LIGHTS.find((l) => s <= l.to)!;
  const desc: Record<string, string> = { 藍燈: '景氣低迷', 黃藍燈: '景氣轉向，需注意', 綠燈: '景氣穩定', 黃紅燈: '景氣轉向，需注意', 紅燈: '景氣熱絡' };
  return (
    <Frame title="動手試試" hint="拉動分數，看燈號與 PMI 怎麼判讀">
      <p className="text-body-sm font-bold text-ink">景氣對策信號（9～45 分）</p>
      <Gauge min={9} max={45} value={s} bands={LIGHTS} unit=" 分" />
      <div className="mt-2">
        <Slider label="綜合分數" value={s} min={9} max={45} onChange={setS} unit=" 分" />
      </div>
      <p className="mt-1 text-body-sm text-ink">
        {s} 分是<b style={{ color: light.color === '#facc15' ? '#ca8a04' : light.color }}>{light.label}</b>：{desc[light.label]}。
      </p>
      <p className="mt-5 text-body-sm font-bold text-ink">PMI 採購經理人指數</p>
      <Gauge min={35} max={65} value={p} bands={[{ to: 50, color: 'rgb(var(--down))', label: '收縮' }, { to: 65, color: 'rgb(var(--up))', label: '擴張' }]} />
      <div className="mt-2">
        <Slider label="PMI" value={p} min={35} max={65} step={0.5} onChange={setP} />
      </div>
      <p className="mt-1 text-body-sm text-ink">{p > 50 ? `${p} 高於 50：多數採購經理覺得這個月比上個月好（擴張）。` : p < 50 ? `${p} 低於 50：多數採購經理覺得這個月比上個月差（收縮）。` : '剛好 50：持平。'}</p>
    </Frame>
  );
}

// 匯率
function FxCalc() {
  return (
    <Calc
      hint="外資用美元換新台幣買台股"
      fields={[
        { key: 'usd', label: '投入美元', def: 100, min: 10, max: 1000, step: 10, unit: '萬' },
        { key: 'a', label: '換匯時匯率', def: 32, min: 27, max: 36, step: 0.1, unit: '' },
        { key: 'b', label: '匯回時匯率', def: 30.5, min: 27, max: 36, step: 0.1, unit: '' },
        { key: 's', label: '台股漲跌', def: 0, min: -30, max: 30, step: 1, unit: '%' },
      ]}
      compute={(v) => {
        const twd = v.usd! * v.a!;
        const back = (twd * (1 + v.s! / 100)) / v.b!;
        const r = (back / v.usd! - 1) * 100;
        return [
          { label: '換到新台幣', value: `${f0(twd)} 萬` },
          { label: '匯回美元', value: `${f1(back)} 萬` },
          { label: '以美元計的報酬', value: pct(r), tone: r >= 0 ? 'up' : 'down', big: true },
        ];
      }}
      note={(v) => (v.b! < v.a! ? `新台幣升值（${v.a} → ${v.b}）：就算台股沒漲，外資換回美元也多賺了匯差。所以新台幣升值時，外資常常比較願意匯入。` : v.b! > v.a! ? `新台幣貶值（${v.a} → ${v.b}）：股票就算沒跌，換回美元也會虧。` : '匯率沒變，報酬只來自股價。')}
    />
  );
}

function CaseFx() {
  return (
    <CaseSeries
      k="usdtwd"
      hint="美元兌新台幣（非官方來源：Yahoo Finance）"
      link={{ href: '/macro', label: '看總體經濟' }}
      load={() => loadRows<{ date: string; close: number }>('usdtwd', () => supabase.from('commodity_daily').select('date, close').eq('symbol', 'usdtwd').order('date', { ascending: false }).limit(250))}
      build={(rows0) => {
        const rows = rows0.slice().reverse();
        if (rows.length < 10) return null;
        const v = rows.map((r) => Number(r.close));
        const first = v[0]!;
        const last = v.at(-1)!;
        return {
          labels: rows.map((r) => ymd(r.date)),
          series: [{ name: '美元兌新台幣', color: C2, values: v }],
          digits: 2,
          caption: <>{ymd(rows[0]!.date)} 是 {f2(first)}，{ymd(rows.at(-1)!.date)} 是 {f2(last)}。數字變小代表 1 美元換到的新台幣變少，也就是新台幣升值；這段期間新台幣{last < first ? '升值' : '貶值'}了約 {f1(Math.abs((first / last - 1) * 100))}%。</>,
        };
      }}
    />
  );
}

// 原油與黃金
function CaseOilGold() {
  return (
    <CaseSeries
      k="oil-gold"
      hint="最近一年，都從 100 起算（非官方來源：Yahoo Finance）"
      link={{ href: '/macro', label: '看總體經濟' }}
      load={() =>
        Promise.all([
          loadRows<{ date: string; close: number }>('gold', () => supabase.from('commodity_daily').select('date, close').eq('symbol', 'gold_fut').order('date', { ascending: false }).limit(250)),
          loadRows<{ date: string; close: number }>('wti', () => supabase.from('commodity_daily').select('date, close').eq('symbol', 'wti_fut').order('date', { ascending: false }).limit(250)),
          loadDaily('TAIEX', 250),
        ])
      }
      build={([g0, o0, tx]) => {
        const g = new Map(g0.map((r) => [r.date, Number(r.close)]));
        const o = new Map(o0.map((r) => [r.date, Number(r.close)]));
        const t = new Map(tx.dates.map((d, i) => [d, tx.bars[i]!.c]));
        const dates = [...g.keys()].filter((d) => o.has(d)).sort();
        if (dates.length < 20) return null;
        const norm = (m: Map<string, number>) => {
          const f = dates.map((d) => m.get(d)).find((x) => x !== undefined)!;
          return dates.map((d) => (m.has(d) ? (m.get(d)! / f) * 100 : null));
        };
        const s = [norm(g), norm(o), norm(t)];
        const end = s.map((a) => (a.filter((x): x is number => x !== null).at(-1) ?? 100) - 100);
        return {
          labels: dates.map(ymd),
          series: [
            { name: '黃金', color: C1, values: s[0]! },
            { name: '原油（WTI）', color: MUTE, values: s[1]! },
            { name: '加權指數', color: BRAND, values: s[2]! },
          ],
          refs: [{ v: 100 }],
          caption: <>這一年：黃金 {pct(end[0]!)}、原油 {pct(end[1]!)}、加權指數 {pct(end[2]!)}。三條線常常不同方向——黃金常在市場擔心風險時受青睞，原油反映景氣與供需，所以它們常被拿來和股票互相對照。</>,
        };
      }}
    />
  );
}

// PCR
function CasePcr() {
  return (
    <CaseCustom
      k="pcr"
      hint="臺灣期貨交易所・臺指選擇權 Put/Call Ratio"
      link={{ href: '/macro?tab=tw', label: '看總體經濟的 PCR 卡片' }}
      load={() => Promise.all([loadRows<{ trade_date: string; pcr_oi: number; pcr_volume: number }>('pcr', () => supabase.from('options_pcr').select('trade_date, pcr_oi, pcr_volume').order('trade_date', { ascending: false }).limit(120)), loadDaily('TAIEX', 250)])}
      render={([p0, tx]) => {
        const p = p0.slice().reverse();
        if (p.length < 10) return <p className="text-body-sm text-ink-mute">資料不足。</p>;
        const t = new Map(tx.dates.map((d, i) => [d, tx.bars[i]!.c]));
        let hi = 0;
        let lo = 0;
        p.forEach((r, i) => {
          if (Number(r.pcr_oi) > Number(p[hi]!.pcr_oi)) hi = i;
          if (Number(r.pcr_oi) < Number(p[lo]!.pcr_oi)) lo = i;
        });
        return (
          <>
            <p className="mb-1 text-body-sm font-bold text-ink">未平倉 PCR</p>
            <SeriesChart labels={p.map((r) => ymd(r.trade_date))} series={[{ name: '未平倉 PCR', color: C3, values: p.map((r) => Number(r.pcr_oi)) }]} refs={[{ v: 1, label: '1：賣權＝買權', color: WARN }]} digits={2} height={130} marks={[{ i: hi, text: '最高', color: C3 }, { i: lo, text: '最低', color: C3 }]} />
            <p className="mb-1 mt-3 text-body-sm font-bold text-ink">同期間的加權指數</p>
            <SeriesChart labels={p.map((r) => ymd(r.trade_date))} series={[{ name: '加權指數', color: BRAND, values: p.map((r) => t.get(r.trade_date) ?? null) }]} digits={0} height={110} />
            <p className="mt-3 rounded-md bg-brand-soft/60 px-3 py-2 text-body-sm leading-7 text-ink">
              這段期間，未平倉 PCR 最高在 {ymd(p[hi]!.trade_date)}（{f2(Number(p[hi]!.pcr_oi))}），最低在 {ymd(p[lo]!.trade_date)}（{f2(Number(p[lo]!.pcr_oi))}）。對照下面的大盤看看：PCR 到極端時，大盤之後是順著走，還是反過來？兩種解讀都有人用，沒有固定答案。
            </p>
          </>
        );
      }}
    />
  );
}

// 景氣循環
function CyclePic() {
  const [box, s] = useSvgScale(600);
  const tight = s > 1.4; // 手機：圖裡只留階段名稱，說明移到圖下
  const phases = [
    { name: '復甦', x: 75, color: C4, desc: '利率低、獲利好轉' },
    { name: '擴張', x: 225, color: 'rgb(var(--up))', desc: '需求強、可能升息' },
    { name: '趨緩', x: 375, color: C1, desc: '通膨利率偏高' },
    { name: '衰退', x: 525, color: 'rgb(var(--down))', desc: '獲利衰退、降息' },
  ];
  const y = (x: number) => 95 - Math.sin((x / 600) * Math.PI * 2 - Math.PI / 2) * 55;
  let d = '';
  for (let x = 0; x <= 600; x += 6) d += `${x ? 'L' : 'M'}${x},${y(x).toFixed(1)}`;
  return (
    <Frame title="圖解" hint="景氣在四個階段之間循環">
      <div ref={box}>
      <svg viewBox={`0 0 600 ${tight ? 175 + 16 * s : 210}`} className="block w-full" role="img" aria-label="景氣循環四階段">
        {phases.map((p, i) => (
          <rect key={p.name} x={i * 150} y={20} width={150} height={150} fill={p.color} opacity={0.08} />
        ))}
        <path d={d} fill="none" stroke="rgb(var(--ink))" strokeWidth={2.5} />
        {phases.map((p) => (
          <g key={p.name}>
            <text x={p.x} y={tight ? 170 + 14 * s : 190} textAnchor="middle" className="font-bold" style={{ fill: p.color, fontSize: 14 * Math.min(s, 1.8) }}>
              {p.name}
            </text>
            {!tight && (
              <text x={p.x} y={206} textAnchor="middle" style={{ fill: 'rgb(var(--ink-soft))', fontSize: 11 }}>
                {p.desc}
              </text>
            )}
          </g>
        ))}
        <text x={tight ? 160 : 150} y={20 + 13 * s} textAnchor="middle" style={{ fill: MUTE, fontSize: 11 * s }}>
          {tight ? '股市常先反應' : '股市常在這之前先反應'}
        </text>
      </svg>
      </div>
      {tight && (
        <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-body-sm leading-6">
          {phases.map((p) => (
            <div key={p.name} className="flex gap-1.5">
              <dt className="shrink-0 font-bold" style={{ color: p.color }}>{p.name}</dt>
              <dd className="text-ink-soft">{p.desc}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="mt-1 text-body-sm leading-6 text-ink-soft">股市常被說是「經濟的櫥窗」，會比經濟數據早幾個月反應，所以景氣最差的時候，股價可能已經開始回升。每一輪循環的長短都不一樣，事前很難精準判斷現在在哪一段。</p>
    </Frame>
  );
}

export const MACRO: Record<string, () => React.ReactNode> = {
  'rate-calc': RateCalc,
  'case-fomc': CaseFomc,
  'case-curve': CaseCurve,
  'inflation-calc': InflationCalc,
  'case-cpi': CaseCpi,
  'case-jobs': CaseJobs,
  'light-gauge': LightGauge,
  'fx-calc': FxCalc,
  'case-fx': CaseFx,
  'case-oil-gold': CaseOilGold,
  'case-pcr': CasePcr,
  'cycle-pic': CyclePic,
};
