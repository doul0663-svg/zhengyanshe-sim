'use client';

import { supabase } from '@/lib/supabase/client';
import { BRAND, C1, C2, C4, Calc, ChoiceQuiz, DOWN, UP, WARN } from './kit';
import { CaseSeries, f0, f1, f2, loadRows, pct, ymd } from './cases';

/** 第 3 級：基本面。真實案例讀網站資料庫的月營收、EPS、本益比、淨值比、殖利率（證交所、櫃買、公開資訊觀測站）。 */

const NAMES: Record<string, string> = { '2330': '台積電', '2317': '鴻海', '2454': '聯發科', '2882': '國泰金', '2002': '中鋼', '2412': '中華電', '2603': '長榮', '0056': '0056', '1216': '統一', '2891': '中信金' };

// 月營收
function YoyCalc() {
  return (
    <Calc
      fields={[
        { key: 'now', label: '這個月營收', def: 8, min: 1, max: 30, step: 0.5, unit: '億' },
        { key: 'prev', label: '上個月', def: 10, min: 1, max: 30, step: 0.5, unit: '億' },
        { key: 'ly', label: '去年同月', def: 7, min: 1, max: 30, step: 0.5, unit: '億' },
      ]}
      compute={(v) => {
        const mom = ((v.now! - v.prev!) / v.prev!) * 100;
        const yoy = ((v.now! - v.ly!) / v.ly!) * 100;
        return [
          { label: '月增率（和上個月比）', value: pct(mom), tone: mom >= 0 ? 'up' : 'down' },
          { label: '年增率（和去年同月比）', value: pct(yoy), tone: yoy >= 0 ? 'up' : 'down' },
        ];
      }}
      bars={(v) => [
        { label: '去年同月', value: v.ly!, color: 'rgb(var(--line-strong))', text: `${v.ly} 億` },
        { label: '上個月', value: v.prev!, color: 'rgb(var(--line-strong))', text: `${v.prev} 億` },
        { label: '這個月', value: v.now!, color: BRAND, text: `${v.now} 億` },
      ]}
      note={(v) => {
        const mom = v.now! - v.prev!;
        const yoy = v.now! - v.ly!;
        return mom < 0 && yoy > 0 ? '月增率是負的、年增率是正的：可能只是季節因素（例如 2 月工作天少），和去年同月比其實有成長。' : mom > 0 && yoy < 0 ? '月增率是正的、年增率是負的：比上個月好，但還沒回到去年的水準。' : '年增率排除了季節因素，通常比月增率更能看出趨勢。';
      }}
    />
  );
}

function CaseRevenue() {
  return (
    <CaseSeries
      k="rev-2330"
      hint="台積電・每月營收（公開資訊觀測站）"
      link={{ href: '/stock/2330?tab=籌碼財務', label: '看台積電的基本面' }}
      load={() => loadRows<{ year_month: string; revenue: number; yoy: number | null; mom: number | null }>('rev-2330', () => supabase.from('monthly_revenue').select('year_month, revenue, yoy, mom').eq('code', '2330').order('year_month'))}
      build={(rows) => {
        if (rows.length < 3) return null;
        const last = rows.at(-1)!;
        let best = 0;
        rows.forEach((r, i) => {
          if ((r.yoy ?? -1e9) > (rows[best]!.yoy ?? -1e9)) best = i;
        });
        const ym = (s: string) => `${s.slice(0, 4)} ${Number(s.slice(5))}月`;
        return {
          labels: rows.map((r) => ym(r.year_month)),
          series: [{ name: '月營收', color: BRAND, values: rows.map((r) => Number(r.revenue) / 1e5) }],
          kind: 'bar',
          unit: '億',
          digits: 0,
          marks: [{ i: rows.length - 1, text: `年增 ${pct(Number(last.yoy ?? 0))}`, color: Number(last.yoy ?? 0) >= 0 ? UP : DOWN }],
          caption: (
            <>
              最新一個月（{ym(last.year_month)}）營收 {f0(Number(last.revenue) / 1e5)} 億元，月增率 {pct(Number(last.mom ?? 0))}、年增率 {pct(Number(last.yoy ?? 0))}。這段期間年增率最高的是 {ym(rows[best]!.year_month)} 的 {pct(Number(rows[best]!.yoy ?? 0))}。每個月 10 日前會公布上個月的營收。
            </>
          ),
        };
      }}
    />
  );
}

// 損益表與三率
function MarginCalc() {
  return (
    <Calc
      hint="損益表由上往下，一層一層扣掉"
      fields={[
        { key: 'rev', label: '營收', def: 100, min: 10, max: 300, step: 5, unit: '億' },
        { key: 'cost', label: '營業成本', def: 60, min: 0, max: 300, step: 5, unit: '億' },
        { key: 'opex', label: '營業費用', def: 15, min: 0, max: 100, step: 1, unit: '億' },
        { key: 'other', label: '業外＋稅（淨額）', def: -3, min: -50, max: 50, step: 1, unit: '億' },
      ]}
      compute={(v) => {
        const gp = v.rev! - v.cost!;
        const op = gp - v.opex!;
        const ni = op + v.other!;
        const r = (x: number) => `${f1((x / v.rev!) * 100)}%`;
        return [
          { label: '毛利率', value: r(gp), tone: gp >= 0 ? 'up' : 'down' },
          { label: '營業利益率', value: r(op), tone: op >= 0 ? 'up' : 'down' },
          { label: '淨利率', value: r(ni), tone: ni >= 0 ? 'up' : 'down' },
        ];
      }}
      bars={(v) => {
        const gp = v.rev! - v.cost!;
        const op = gp - v.opex!;
        const ni = op + v.other!;
        return [
          { label: '營收', value: v.rev!, color: 'rgb(var(--line-strong))', text: `${v.rev} 億` },
          { label: '毛利', value: gp, color: gp >= 0 ? C2 : DOWN, text: `${gp} 億` },
          { label: '營業利益', value: op, color: op >= 0 ? C4 : DOWN, text: `${op} 億` },
          { label: '稅後淨利', value: ni, color: ni >= 0 ? BRAND : DOWN, text: `${ni} 億` },
        ];
      }}
      note={(v) => {
        const gp = v.rev! - v.cost!;
        const op = gp - v.opex!;
        const ni = op + v.other!;
        return op < 0 && ni > 0 ? '本業（營業利益）虧錢，卻靠業外收入讓淨利變正的。這種獲利通常比較不能持續。' : '毛利率看產品賺不賺錢，營業利益率看本業，淨利率才是最後股東分到的。';
      }}
    />
  );
}

// EPS
function EpsCalc() {
  return (
    <Calc
      fields={[
        { key: 'ni', label: '稅後淨利', def: 50, min: 1, max: 500, step: 1, unit: '億' },
        { key: 'sh', label: '流通股數', def: 10, min: 1, max: 300, step: 1, unit: '億股' },
      ]}
      compute={(v) => [{ label: 'EPS（每股盈餘）', value: `${f2(v.ni! / v.sh!)} 元`, tone: 'brand', big: true }]}
      note={(v) => `同樣賺 ${v.ni} 億，股數越多，每一股分到的越少。公司增資發新股時，就算淨利不變，EPS 也會被「稀釋」。`}
    />
  );
}

const EPS_CODES = ['2330', '2454', '2317'];
function CaseEps() {
  return (
    <CaseSeries
      k="eps-3"
      hint="台積電、聯發科、鴻海・單季 EPS"
      link={{ href: '/stock/2330?tab=籌碼財務', label: '看台積電的基本面' }}
      load={() => loadRows<{ code: string; year_quarter: string; eps: number }>('eps-3', () => supabase.from('eps_quarterly').select('code, year_quarter, eps').in('code', EPS_CODES).order('year_quarter'))}
      build={(rows) => {
        const qs = [...new Set(rows.map((r) => r.year_quarter))].sort().slice(-6);
        if (qs.length === 0) return null;
        const get = (c: string, q: string) => {
          const r = rows.find((x) => x.code === c && x.year_quarter === q);
          return r ? Number(r.eps) : null;
        };
        const lastQ = qs.at(-1)!;
        return {
          labels: qs.map((q) => `${q.slice(0, 4)} 第${q.slice(5)}季`),
          series: EPS_CODES.map((c, i) => ({ name: NAMES[c]!, color: [BRAND, C2, C1][i], values: qs.map((q) => get(c, q)) })),
          kind: 'bar',
          unit: '元',
          caption: (
            <>
              {lastQ.slice(0, 4)} 第 {lastQ.slice(5)} 季：{EPS_CODES.map((c) => `${NAMES[c]} ${f2(get(c, lastQ) ?? 0)} 元`).join('、')}。EPS 只能和自己過去比、看趨勢，不能說 EPS 高的公司就比較好——還要看股價（下一課的本益比）。
            </>
          ),
        };
      }}
    />
  );
}

// 本益比
function PeCalc() {
  return (
    <Calc
      fields={[
        { key: 'p', label: '股價', def: 600, min: 10, max: 2000, step: 10, unit: '元' },
        { key: 'eps', label: '近四季 EPS', def: 30, min: 0.5, max: 120, step: 0.5, unit: '元' },
      ]}
      compute={(v) => {
        const pe = v.p! / v.eps!;
        return [
          { label: '本益比', value: `${f1(pe)} 倍`, tone: 'brand', big: true },
          { label: '本益比 12 倍時股價', value: `${f0(v.eps! * 12)} 元` },
          { label: '本益比 16 倍時股價', value: `${f0(v.eps! * 16)} 元` },
          { label: '本益比 20 倍時股價', value: `${f0(v.eps! * 20)} 元` },
        ];
      }}
      note={(v) => `本益比 ${f1(v.p! / v.eps!)} 倍：如果每年都賺一樣多，要 ${f1(v.p! / v.eps!)} 年才把股價賺回來。河流圖就是把「EPS × 不同倍數」畫成幾條線，看股價落在哪一條附近。`}
    />
  );
}

type Val = { code: string; date: string; pe: number | null; pb: number | null; dividend_yield: number | null };
const loadValLatest = (codes: string[]) =>
  loadRows<Val>(`val-${codes.join(',')}`, async () => {
    const last = await supabase.from('valuation_daily').select('date').eq('code', '2330').order('date', { ascending: false }).limit(1);
    const d = (last.data?.[0] as { date: string } | undefined)?.date ?? '';
    return supabase.from('valuation_daily').select('code, date, pe, pb, dividend_yield').eq('date', d).in('code', codes);
  });

function CasePe() {
  return (
    <CaseSeries
      k="pe-2330"
      hint="台積電・每天的本益比（證交所）"
      link={{ href: '/stock/2330?tab=籌碼財務', label: '看台積電的本益比河流圖' }}
      load={() => Promise.all([
        loadRows<Val>('pe-2330', () => supabase.from('valuation_daily').select('code, date, pe, pb, dividend_yield').eq('code', '2330').order('date', { ascending: false }).limit(250)),
        loadValLatest(['2002', '2603', '2330']),
      ])}
      build={([rows0, latest]) => {
        const rows = rows0.slice().reverse().filter((r) => r.pe !== null);
        if (rows.length < 10) return null;
        let hi = 0;
        let lo = 0;
        rows.forEach((r, i) => {
          if (r.pe! > rows[hi]!.pe!) hi = i;
          if (r.pe! < rows[lo]!.pe!) lo = i;
        });
        const cs = latest.find((r) => r.code === '2002');
        const em = latest.find((r) => r.code === '2603');
        return {
          labels: rows.map((r) => ymd(r.date)),
          series: [{ name: '本益比', color: BRAND, values: rows.map((r) => r.pe) }],
          unit: '倍',
          marks: [
            { i: hi, text: `最高 ${f1(rows[hi]!.pe!)}`, color: UP },
            { i: lo, text: `最低 ${f1(rows[lo]!.pe!)}`, color: DOWN },
          ],
          caption: (
            <>
              <p>
                一年內，台積電的本益比在 {f1(rows[lo]!.pe!)}～{f1(rows[hi]!.pe!)} 倍之間變動（{ymd(rows[lo]!.date)} 最低、{ymd(rows[hi]!.date)} 最高）。同一家公司，市場願意給的倍數也會隨氣氛改變。
              </p>
              {cs?.pe && cs.pe > 60 && (
                <p className="mt-1.5">中鋼本益比 {f0(cs.pe)} 倍——不是股價很貴，而是最近獲利很少，分母太小讓本益比失真。</p>
              )}
              {em?.pe && em.pe < 12 && (
                <p className="mt-1.5">長榮只有 {f1(em.pe)} 倍——航運是景氣循環股，獲利高峰時本益比常常最低，不一定代表便宜。</p>
              )}
            </>
          ),
        };
      }}
    />
  );
}

// 股價淨值比
function PbCalc() {
  return (
    <Calc
      fields={[
        { key: 'p', label: '股價', def: 30, min: 1, max: 1000, step: 1, unit: '元' },
        { key: 'bv', label: '每股淨值', def: 25, min: 1, max: 300, step: 1, unit: '元' },
      ]}
      compute={(v) => {
        const pb = v.p! / v.bv!;
        return [{ label: '股價淨值比', value: `${f2(pb)} 倍`, tone: pb < 1 ? 'down' : 'up', big: true }];
      }}
      note={(v) => (v.p! / v.bv! < 1 ? '股價比每股淨值還低（P/B < 1）：市場用低於帳面價值的價格在賣。可能是被低估，也可能是市場擔心公司資產會縮水或長期賺不到錢。' : 'P/B > 1：市場願意用高於帳面價值的價格買，通常是因為公司用這些資產能賺到不錯的報酬（ROE 高）。')}
    />
  );
}

const PB_CODES = ['2454', '2330', '2412', '2882', '2317', '2603', '2002'];
function CasePb() {
  return (
    <CaseSeries
      k="pb-cmp"
      hint="幾家公司最新的股價淨值比（證交所）"
      load={() => loadValLatest(PB_CODES)}
      build={(rows) => {
        const list = PB_CODES.map((c) => rows.find((r) => r.code === c)).filter((r): r is Val => !!r && r.pb !== null);
        if (list.length < 3) return null;
        return {
          labels: list.map((r) => NAMES[r.code]!),
          series: [{ name: '股價淨值比', values: list.map((r) => r.pb) }],
          kind: 'bar',
          unit: '倍',
          refs: [{ v: 1, label: '1 倍＝股價等於淨值', color: WARN }],
          caption: <>{ymd(list[0]!.date)} 的資料。IC 設計、晶圓代工這類「靠技術和人才賺錢」的公司 P/B 很高；鋼鐵、航運、金融這類資產很重的公司 P/B 低，常常在 1 倍上下。P/B 比較適合拿來看資產重的產業，以及同一家公司和自己的過去比。</>,
        };
      }}
    />
  );
}

// 殖利率
function YieldCalc() {
  return (
    <Calc
      fields={[
        { key: 'p', label: '股價', def: 50, min: 5, max: 1000, step: 1, unit: '元' },
        { key: 'd', label: '現金股利', def: 2.5, min: 0, max: 50, step: 0.1, unit: '元' },
      ]}
      compute={(v) => [
        { label: '殖利率', value: `${f2((v.d! / v.p!) * 100)}%`, tone: 'brand' },
        { label: '除息參考價', value: `${f2(v.p! - v.d!)} 元`, tone: 'down' },
        { label: '1 張領到', value: `${f0(v.d! * 1000)} 元`, tone: 'up' },
      ]}
      note={(v) => `除息當天，股價會先扣掉 ${v.d} 元，所以「領股利」本身不會讓你變有錢——錢只是從股價移到你的帳戶（還要繳稅與補充保費）。之後股價漲回 ${v.p} 元，才叫「填息」。`}
    />
  );
}

const YLD_CODES = ['2603', '2891', '2882', '1216', '2412', '2330'];
function CaseYield() {
  return (
    <CaseSeries
      k="yld-cmp"
      hint="幾家公司最新的殖利率（證交所）"
      load={() => loadValLatest(YLD_CODES)}
      build={(rows) => {
        const list = YLD_CODES.map((c) => rows.find((r) => r.code === c)).filter((r): r is Val => !!r && r.dividend_yield !== null);
        if (list.length < 3) return null;
        return {
          labels: list.map((r) => NAMES[r.code]!),
          series: [{ name: '殖利率', color: C4, values: list.map((r) => r.dividend_yield) }],
          kind: 'bar',
          unit: '%',
          caption: (
            <>
              {ymd(list[0]!.date)} 的資料，殖利率最高的是{NAMES[[...list].sort((a, b) => b.dividend_yield! - a.dividend_yield!)[0]!.code]}。殖利率是用「過去發的股利」算的：航運這類景氣循環股，股利跟著運價大起大落，去年發得多不代表今年也一樣；中華電、統一這類獲利穩定的公司，殖利率不一定最高，但比較穩。看殖利率，要一起看股利能不能持續。
            </>
          ),
        };
      }}
    />
  );
}

// ROE（杜邦分析）
function RoeCalc() {
  return (
    <Calc
      hint="ROE ＝ 淨利率 × 總資產週轉率 × 權益乘數"
      fields={[
        { key: 'm', label: '淨利率', def: 10, min: 1, max: 50, step: 1, unit: '%' },
        { key: 't', label: '總資產週轉率', def: 0.8, min: 0.1, max: 3, step: 0.1, unit: '次' },
        { key: 'l', label: '權益乘數', def: 1.8, min: 1, max: 10, step: 0.1, unit: '倍' },
      ]}
      compute={(v) => {
        const roe = v.m! * v.t! * v.l!;
        return [
          { label: 'ROE', value: `${f1(roe)}%`, tone: roe >= 15 ? 'up' : 'brand', big: true },
          { label: '負債佔資產約', value: `${f0((1 - 1 / v.l!) * 100)}%`, tone: v.l! > 4 ? 'warn' : undefined },
        ];
      }}
      note={(v) => (v.l! > 4 ? `權益乘數 ${v.l} 倍：大部分的錢是借來的。ROE 看起來很漂亮，但其實是靠借款放大，景氣不好時風險也被放大（金融業天生就是這樣）。` : v.m! >= 20 ? '高淨利率帶來的 ROE：產品有定價能力，通常是最健康的來源。' : '試試看：只把權益乘數拉高，ROE 也會變高——這就是為什麼要拆開看 ROE 從哪裡來。')}
    />
  );
}

// 資產負債表
function BalanceCalc() {
  return (
    <Calc
      hint="資產 ＝ 負債 ＋ 股東權益"
      fields={[
        { key: 'a', label: '總資產', def: 1000, min: 100, max: 3000, step: 50, unit: '億' },
        { key: 'l', label: '總負債', def: 600, min: 0, max: 3000, step: 50, unit: '億' },
        { key: 'ca', label: '流動資產', def: 300, min: 0, max: 3000, step: 10, unit: '億' },
        { key: 'cl', label: '流動負債', def: 200, min: 1, max: 3000, step: 10, unit: '億' },
      ]}
      compute={(v) => {
        const eq = v.a! - v.l!;
        const dr = (v.l! / v.a!) * 100;
        const cr = (v.ca! / v.cl!) * 100;
        return [
          { label: '股東權益', value: `${f0(eq)} 億`, tone: eq < 0 ? 'down' : undefined },
          { label: '負債比率', value: `${f0(dr)}%`, tone: dr > 70 ? 'warn' : undefined },
          { label: '流動比率', value: `${f0(cr)}%`, tone: cr < 100 ? 'warn' : 'up' },
        ];
      }}
      bars={(v) => [
        { label: '負債', value: v.l!, color: 'rgb(var(--warn))', text: `${f0(v.l!)} 億` },
        { label: '股東權益', value: Math.max(0, v.a! - v.l!), color: BRAND, text: `${f0(v.a! - v.l!)} 億` },
      ]}
      note={(v) => ((v.ca! / v.cl!) * 100 < 100 ? '流動比率低於 100%：一年內要還的錢，比一年內能變現的資產還多，短期資金比較吃緊。' : v.l! > v.a! ? '負債比資產還多：股東權益是負的，代表公司資不抵債。' : '負債比率要和同產業比；流動比率一般希望高於 100%。')}
    />
  );
}

// 現金流量表
function CashCalc() {
  return (
    <Calc
      hint="帳上賺錢，不等於收到現金"
      fields={[
        { key: 'ni', label: '稅後淨利', def: 20, min: -20, max: 100, step: 1, unit: '億' },
        { key: 'dep', label: '折舊（加回）', def: 8, min: 0, max: 50, step: 1, unit: '億' },
        { key: 'ar', label: '應收帳款增加', def: 3, min: -20, max: 60, step: 1, unit: '億' },
        { key: 'inv', label: '存貨增加', def: 0, min: -20, max: 60, step: 1, unit: '億' },
        { key: 'capex', label: '資本支出', def: 15, min: 0, max: 100, step: 1, unit: '億' },
      ]}
      compute={(v) => {
        const ocf = v.ni! + v.dep! - v.ar! - v.inv!;
        const fcf = ocf - v.capex!;
        return [
          { label: '營業現金流（約）', value: `${f0(ocf)} 億`, tone: ocf >= 0 ? 'up' : 'down' },
          { label: '自由現金流（約）', value: `${f0(fcf)} 億`, tone: fcf >= 0 ? 'up' : 'down' },
        ];
      }}
      bars={(v) => {
        const ocf = v.ni! + v.dep! - v.ar! - v.inv!;
        return [
          { label: '帳上淨利', value: v.ni!, color: 'rgb(var(--line-strong))', text: `${v.ni} 億` },
          { label: '營業現金流', value: ocf, color: ocf >= 0 ? BRAND : DOWN, text: `${f0(ocf)} 億` },
          { label: '自由現金流', value: ocf - v.capex!, color: ocf - v.capex! >= 0 ? C4 : DOWN, text: `${f0(ocf - v.capex!)} 億` },
        ];
      }}
      note={(v) => (v.ni! > 0 && v.ni! + v.dep! - v.ar! - v.inv! < 0 ? '帳上賺錢，現金卻流出：賣出去的貨還沒收到錢（應收增加），或貨堆在倉庫（存貨增加）。如果連續好幾季都這樣，要特別小心。' : '把應收帳款或存貨調高，看看營業現金流怎麼被「吃掉」。')}
    />
  );
}

function FundQuiz() {
  return (
    <ChoiceQuiz
      cols={1}
      items={[
        { q: '一家公司營收創新高，但毛利率從 40% 掉到 30%，最可能代表？', options: ['產品越來越好賣，完全是好消息', '賣得多，但每賣一個賺得比較少（可能降價或成本上升）', '公司一定在作帳'], answer: 1, why: '營收和三率要一起看。量增但毛利率下滑，常見原因是降價搶單、原料漲價或產品組合變差。' },
        { q: '中鋼本益比 400 多倍，代表什麼？', options: ['股價貴到不合理', '獲利很少，分母太小讓本益比失真', '市場非常看好'], answer: 1, why: '獲利接近零時，本益比會變得很大甚至沒有意義。這時改看 P/B 或景氣循環位置比較合適。' },
      ]}
    />
  );
}

export const FUND: Record<string, () => React.ReactNode> = {
  'yoy-calc': YoyCalc,
  'case-revenue': CaseRevenue,
  'margin-calc': MarginCalc,
  'eps-calc': EpsCalc,
  'case-eps': CaseEps,
  'pe-calc': PeCalc,
  'case-pe': CasePe,
  'pb-calc': PbCalc,
  'case-pb': CasePb,
  'yield-calc': YieldCalc,
  'case-yield': CaseYield,
  'roe-calc': RoeCalc,
  'balance-calc': BalanceCalc,
  'cash-calc': CashCalc,
  'fund-quiz': FundQuiz,
};

