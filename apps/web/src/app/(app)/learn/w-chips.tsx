'use client';

import { supabase } from '@/lib/supabase/client';
import { BRAND, C1, C2, Calc, DOWN, Legend, MiniChart, SeriesChart, UP, WARN } from './kit';
import { CaseCustom, CaseSeries, f0, f1, loadDaily, loadRows, pct, ymd } from './cases';

/** 第 5 級：籌碼面。真實案例讀證交所三大法人、融資融券、當沖，以及集保的股權分散表。 */

type Chip = { date: string; foreign_net: number | null; trust_net: number | null; dealer_net: number | null; margin_balance: number | null; short_balance: number | null };
const loadChips = (code: string) => loadRows<Chip>(`chips-${code}`, () => supabase.from('chips_daily').select('date, foreign_net, trust_net, dealer_net, margin_balance, short_balance').eq('code', code).order('date', { ascending: false }).limit(250));

// 三大法人：台積電
function CaseInst() {
  return (
    <CaseCustom
      k="inst-2330"
      hint="台積電・外資每天買賣超（張）"
      link={{ href: '/stock/2330?tab=籌碼財務', label: '看台積電的籌碼' }}
      load={() => Promise.all([loadDaily('2330', 250), loadChips('2330')])}
      render={([d, chips]) => {
        const n = 60;
        const dates = d.dates.slice(-n);
        const bars = d.bars.slice(-n);
        const map = new Map(chips.map((c) => [c.date, c]));
        const fn = dates.map((x) => map.get(x)?.foreign_net ?? null);
        const sum = fn.reduce<number>((s, v) => s + (v ?? 0), 0);
        let buy = 0;
        let sell = 0;
        fn.forEach((v, i) => {
          if ((v ?? 0) > (fn[buy] ?? 0)) buy = i;
          if ((v ?? 0) < (fn[sell] ?? 0)) sell = i;
        });
        const chg = ((bars.at(-1)!.c - bars[0]!.c) / bars[0]!.c) * 100;
        return (
          <>
            <MiniChart bars={bars} height={150} sub={{ label: '外資買賣超（張）', bars: fn, hlines: [0] }} />
            <p className="mt-3 rounded-md bg-brand-soft/60 px-3 py-2 text-body-sm leading-7 text-ink">
              最近 {n} 個交易日（{ymd(dates[0]!)}～{ymd(dates.at(-1)!)}），外資合計{sum >= 0 ? '買超' : '賣超'} {f0(Math.abs(sum))} 張，同期間股價 {pct(chg)}。買最多的一天是 {ymd(dates[buy]!)}（{f0(fn[buy] ?? 0)} 張），賣最多的一天是 {ymd(dates[sell]!)}（{f0(fn[sell] ?? 0)} 張）。外資買賣和股價常常同方向，但不是每一天都對得上。
            </p>
          </>
        );
      }}
    />
  );
}

function CaseFlows() {
  return (
    <CaseSeries
      k="flows"
      hint="整個上市市場・外資每天買賣超（億元）"
      link={{ href: '/macro', label: '看總體經濟的資金流向' }}
      load={() => loadRows<{ date: string; net: number }>('flows-foreign', () => supabase.from('market_flows').select('date, net').eq('investor', 'foreign').order('date', { ascending: false }).limit(40))}
      build={(rows0) => {
        const rows = rows0.slice().reverse();
        if (rows.length < 5) return null;
        const v = rows.map((r) => Number(r.net) / 1e8);
        const buyDays = v.filter((x) => x > 0).length;
        const sum = v.reduce((s, x) => s + x, 0);
        return {
          labels: rows.map((r) => ymd(r.date)),
          series: [{ name: '外資買賣超', values: v }],
          kind: 'bar',
          signColor: true,
          unit: '億',
          digits: 0,
          caption: <>最近 {rows.length} 個交易日，外資有 {buyDays} 天買超、{rows.length - buyDays} 天賣超，合計{sum >= 0 ? '買超' : '賣超'} {f0(Math.abs(sum))} 億元。紅色是買超、綠色是賣超。</>,
        };
      }}
    />
  );
}

// 融資：維持率
function MarginCalc() {
  return (
    <Calc
      hint="融資買進後，股價下跌會發生什麼事"
      fields={[
        { key: 'p', label: '買進價', def: 100, min: 10, max: 1000, step: 1, unit: '元' },
        { key: 'r', label: '融資成數', def: 60, min: 40, max: 60, step: 10, unit: '%' },
        { key: 'now', label: '現在股價', def: 85, min: 5, max: 1200, step: 1, unit: '元' },
      ]}
      compute={(v) => {
        const loan = v.p! * (v.r! / 100);
        const own = v.p! - loan;
        const ratio = (v.now! / loan) * 100;
        const call = loan * 1.3;
        const loss = ((v.now! - v.p!) / own) * 100;
        return [
          { label: '1 張自備款', value: `${f0(own * 1000)} 元` },
          { label: '1 張借款', value: `${f0(loan * 1000)} 元` },
          { label: '維持率', value: `${f0(ratio)}%`, tone: ratio < 130 ? 'down' : ratio < 150 ? 'warn' : 'brand' },
          { label: '跌破這個價會被追繳', value: `${f1(call)} 元`, tone: 'warn' },
          { label: '對自備款的損益', value: pct(loss), tone: loss >= 0 ? 'up' : 'down', big: true },
        ];
      }}
      bars={(v) => {
        const own = v.p! * (1 - v.r! / 100);
        return [
          { label: '股價變動', value: ((v.now! - v.p!) / v.p!) * 100, color: v.now! >= v.p! ? UP : DOWN, text: pct(((v.now! - v.p!) / v.p!) * 100) },
          { label: '自備款變動', value: ((v.now! - v.p!) / own) * 100, color: v.now! >= v.p! ? UP : DOWN, text: pct(((v.now! - v.p!) / own) * 100) },
        ];
      }}
      note={(v) => {
        const loan = v.p! * (v.r! / 100);
        const ratio = (v.now! / loan) * 100;
        return ratio < 130 ? '維持率低於 130%：券商會追繳保證金，補不出來就會被強制賣出（斷頭），虧損就真的實現了。' : `借錢買股票，漲跌都被放大約 ${f1(1 / (1 - v.r! / 100))} 倍。融資六成時，股價跌約 22% 就會碰到 130% 的追繳線。`;
      }}
    />
  );
}

function CaseMargin() {
  return (
    <CaseCustom
      k="margin-2317"
      hint="鴻海・融資餘額與股價（證交所）"
      link={{ href: '/stock/2317?tab=籌碼財務', label: '看鴻海的融資融券' }}
      load={() => Promise.all([loadDaily('2317', 250), loadChips('2317')])}
      render={([d, chips]) => {
        const n = 120;
        const dates = d.dates.slice(-n);
        const map = new Map(chips.map((c) => [c.date, c.margin_balance]));
        const mb = dates.map((x) => map.get(x) ?? null);
        const px = d.bars.slice(-n).map((b) => b.c);
        const valid = mb.filter((x): x is number => x !== null);
        if (valid.length < 10) return <p className="text-body-sm text-ink-mute">融資資料不足。</p>;
        const norm = (a: (number | null)[]) => {
          const f = a.find((x) => x !== null)!;
          return a.map((x) => (x === null ? null : (x / f) * 100));
        };
        const mChg = (valid.at(-1)! / valid[0]! - 1) * 100;
        const pChg = (px.at(-1)! / px[0]! - 1) * 100;
        return (
          <>
            <SeriesChart labels={dates.map(ymd)} series={[{ name: '股價', color: BRAND, values: norm(px) }, { name: '融資餘額', color: WARN, values: norm(mb) }]} refs={[{ v: 100 }]} />
            <p className="mt-3 rounded-md bg-brand-soft/60 px-3 py-2 text-body-sm leading-7 text-ink">
              兩條線都從 100 起算。最近 {n} 個交易日，鴻海股價 {pct(pChg)}，融資餘額 {pct(mChg)}（最新 {f0(valid.at(-1)!)} 張）。融資多半是散戶在用，股價下跌、融資卻一直增加，常被說成「籌碼凌亂」——套牢的人越多，反彈時賣壓也可能越大。
            </p>
          </>
        );
      }}
    />
  );
}

// 當沖
function DaytradeCalc() {
  return (
    <Calc
      hint="當沖一來一回的成本"
      fields={[
        { key: 'p', label: '股價', def: 100, min: 10, max: 1000, step: 1, unit: '元' },
        { key: 'disc', label: '手續費折扣', def: 6, min: 1, max: 10, step: 0.5, unit: '折' },
        { key: 'times', label: '一個月做幾次', def: 20, min: 1, max: 60, step: 1, unit: '次' },
      ]}
      compute={(v) => {
        const amt = v.p! * 1000;
        const fee = Math.max(20, Math.floor(amt * 0.001425 * (v.disc! / 10)));
        const tax = Math.floor(amt * 0.0015);
        const one = fee * 2 + tax;
        return [
          { label: '一次成本（1 張）', value: `${f0(one)} 元`, tone: 'warn' },
          { label: '要漲多少才打平', value: `${f1(one / 1000)} 元（${((one / amt) * 100).toFixed(2)}%）` },
          { label: `${v.times} 次的成本`, value: `${f0(one * v.times!)} 元`, tone: 'down', big: true },
        ];
      }}
      note={() => '當沖證交稅減半為 0.15%（優惠有期限）。就算勝率一半一半，成本也會一直累積；當天沒沖掉，T+2 就要付全額交割款。'}
    />
  );
}

function CaseDaytrade() {
  return (
    <CaseSeries
      k="dt-2330"
      hint="台積電・當沖佔成交量的比例（證交所）"
      load={() => Promise.all([loadDaily('2330', 250), loadRows<{ date: string; shares: number }>('dt-2330', () => supabase.from('daytrade_daily').select('date, shares').eq('code', '2330').order('date', { ascending: false }).limit(60))])}
      build={([d, dt]) => {
        const vm = new Map(d.dates.map((x, i) => [x, d.vol[i]!]));
        const rows = dt.slice().reverse().filter((r) => vm.get(r.date));
        if (rows.length < 5) return null;
        const v = rows.map((r) => (Number(r.shares) / 1000 / vm.get(r.date)!) * 100);
        const avg = v.reduce((s, x) => s + x, 0) / v.length;
        return {
          labels: rows.map((r) => ymd(r.date)),
          series: [{ name: '當沖比例', color: C1, values: v }],
          kind: 'bar',
          unit: '%',
          refs: [{ v: avg, label: `平均 ${f1(avg)}%`, color: WARN }],
          caption: <>最近 {rows.length} 個交易日，台積電每天的成交量裡，平均約 {f1(avg)}% 是當天買、當天賣掉的當沖。當沖比例很高時，股價的短線波動常會被放大。</>,
        };
      }}
    />
  );
}

// 集保：大戶與散戶
function CaseHolders() {
  return (
    <CaseCustom
      k="holders"
      hint="集保股權分散表・每週更新"
      link={{ href: '/stock/2330?tab=籌碼財務', label: '看台積電的股權分散' }}
      load={async () => {
        const latest = await loadRows<{ data_date: string }>('h-last', () => supabase.from('holders_weekly').select('data_date').eq('code', '2330').order('data_date', { ascending: false }).limit(1));
        const dd = latest[0]?.data_date ?? '';
        const [rows, hist] = await Promise.all([
          loadRows<{ code: string; big1000: number; retail: number | null; holders: number }>(`h-${dd}`, () => supabase.from('holders_weekly').select('code, big1000, retail, holders').eq('data_date', dd).in('code', ['2330', '2317', '2603', '2002', '2412', '0056'])),
          loadRows<{ data_date: string; big1000: number; holders: number }>('h-2330', () => supabase.from('holders_weekly').select('data_date, big1000, holders').eq('code', '2330').order('data_date')),
        ]);
        return { dd, rows, hist };
      }}
      render={({ dd, rows, hist }) => {
        const NAMES: Record<string, string> = { '2330': '台積電', '2317': '鴻海', '2603': '長榮', '2002': '中鋼', '2412': '中華電', '0056': '0056' };
        const list = rows.filter((r) => NAMES[r.code]).sort((a, b) => b.big1000 - a.big1000);
        const first = hist[0];
        const last = hist.at(-1);
        return (
          <>
            <ul className="space-y-1.5">
              {list.map((r) => (
                <li key={r.code} className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-2 text-body-sm">
                  <span className="text-ink-soft">{NAMES[r.code]}</span>
                  <span className="flex h-4 overflow-hidden rounded-sm bg-paper">
                    <span style={{ width: `${r.big1000}%`, background: C2 }} title="千張大戶" />
                  </span>
                  <span className="num text-right text-ink">大戶 {f1(r.big1000)}%</span>
                </li>
              ))}
            </ul>
            <Legend items={[{ color: C2, label: '持有 1,000 張以上的股東，合計持股比例' }]} />
            <p className="mt-3 rounded-md bg-brand-soft/60 px-3 py-2 text-body-sm leading-7 text-ink">
              {ymd(dd)} 的資料。{list[0] && `${NAMES[list[0].code]}的千張大戶持股最高（${f1(list[0].big1000)}%），`}{list.at(-1) && `${NAMES[list.at(-1)!.code]}最低（${f1(list.at(-1)!.big1000)}%）。`}
              {first && last && first !== last && `台積電從 ${ymd(first.data_date)} 到 ${ymd(last.data_date)}，千張大戶由 ${f1(first.big1000)}% 變成 ${f1(last.big1000)}%，股東人數由 ${f0(first.holders)} 人變成 ${f0(last.holders)} 人。`}
              大型權值股的大戶多半是外資與法人；比例高低要和自己過去比，看趨勢。
            </p>
          </>
        );
      }}
    />
  );
}

export const CHIPS: Record<string, () => React.ReactNode> = {
  'case-inst': CaseInst,
  'case-flows': CaseFlows,
  'credit-calc': MarginCalc,
  'case-margin': CaseMargin,
  'daytrade-calc': DaytradeCalc,
  'case-daytrade': CaseDaytrade,
  'case-holders': CaseHolders,
};

