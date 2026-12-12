'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase/client';
import { BRAND, C1, C2, C3, C4, Calc, CardGrid, ChoiceQuiz, CompareTable, DOWN, Frame, MUTE, Steps, Timeline, UP, WARN } from './kit';
import { CaseChart, CaseCustom, CaseSeries, f0, f1, f2, loadDaily, loadRows, pct, ymd } from './cases';

/** 第 1、2 級：認識股票與市場、資料從哪裡來 */

const money = (v: number) => `${f0(v)} 元`;

/** 升降單位（股票） */
export const tick = (p: number) => (p < 10 ? 0.01 : p < 50 ? 0.05 : p < 100 ? 0.1 : p < 500 ? 0.5 : p < 1000 ? 1 : 5);
const fix = (v: number) => Math.round(v * 100) / 100;

// 1-1 什麼是股票：真實的台積電
function CaseOwn() {
  return (
    <CaseCustom
      k="own-2330"
      hint="台積電・公司基本資料與最新收盤"
      link={{ href: '/stock/2330', label: '看台積電的頁面' }}
      load={async () => {
        const [b, d] = await Promise.all([
          loadRows<{ issued_shares: number; short_name: string }>('cb-2330', () => supabase.from('company_basic').select('issued_shares, short_name').eq('stock_id', '2330').limit(1)),
          loadDaily('2330', 250),
        ]);
        return { shares: Number(b[0]?.issued_shares ?? 0), d };
      }}
      render={({ shares, d }) => {
        const close = d.bars[d.bars.length - 1]!.c;
        const date = d.dates[d.dates.length - 1]!;
        const lots = shares / 1000;
        return (
          <div className="space-y-3">
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                ['發行股數', `${f1(shares / 1e8)} 億股`],
                ['等於幾張', `${f1(lots / 1e4)} 萬張`],
                [`${ymd(date)} 收盤`, `${f2(close)} 元`],
                ['買 1 張要', `${f0(close * 1000)} 元`],
              ].map(([k, v]) => (
                <div key={k} className="rounded-lg bg-paper px-3 py-2">
                  <dt className="text-caption text-ink-mute">{k}</dt>
                  <dd className="num text-lg font-bold text-ink">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="rounded-md bg-brand-soft/60 px-3 py-2 text-body-sm leading-7 text-ink">
              台積電被切成約 {f1(lots / 1e4)} 萬張。你買 1 張，就擁有台積電大約 <b className="num">{(1e6 / lots).toFixed(2)}</b> 百萬分之一，也就是全世界的台積電股東裡，你是其中一小份。公司賺錢、配股利時，你照比例分到；股價漲跌，你的那一份也跟著漲跌。
            </p>
          </div>
        );
      }}
    />
  );
}

function ReturnCalc() {
  return (
    <Calc
      fields={[
        { key: 'buy', label: '買進價', def: 100, min: 10, max: 500, step: 1, unit: '元' },
        { key: 'sell', label: '一年後賣出價', def: 108, min: 10, max: 500, step: 1, unit: '元' },
        { key: 'div', label: '這段期間股利', def: 4, min: 0, max: 30, step: 0.5, unit: '元' },
      ]}
      compute={(v) => {
        const gap = v.sell! - v.buy!;
        const total = gap + v.div!;
        return [
          { label: '價差（資本利得）', value: pct((gap / v.buy!) * 100), tone: gap >= 0 ? 'up' : 'down' },
          { label: '股利（現金股利）', value: pct((v.div! / v.buy!) * 100), tone: 'up' },
          { label: '合計報酬（1 張）', value: `${total >= 0 ? '+' : ''}${f0(total * 1000)} 元（${pct((total / v.buy!) * 100)}）`, tone: total >= 0 ? 'up' : 'down', big: true },
        ];
      }}
      note={(v) => (v.sell! < v.buy! && v.sell! - v.buy! + v.div! < 0 ? '拿到股利，但股價跌得比股利多，整體還是虧錢。這就是「領了股利、賠了價差」。' : '持有股票的報酬＝價差＋股利。兩個來源都不保證，價差可能是負的，股利也可能減少或不發。')}
    />
  );
}

// 1-1 上市、上櫃、興櫃
function MarketCompare() {
  return (
    <CompareTable
      hint="三種市場，門檻由高到低"
      head={['', '上市', '上櫃', '興櫃']}
      rows={[
        ['主管單位', '臺灣證券交易所', '證券櫃檯買賣中心', '證券櫃檯買賣中心'],
        ['公司規模', '最大，門檻最高', '中型，門檻次之', '準備上市櫃，門檻最低'],
        ['漲跌幅限制', '±10%', '±10%', '沒有漲跌幅限制'],
        ['怎麼成交', '集中競價', '集中競價', '和推薦證券商議價'],
        ['舉例', '台積電 2330、鴻海 2317', '多為中小型公司', '新創或剛申請的公司'],
      ]}
    />
  );
}

// 1-1 加權指數
function IndexWeight() {
  return (
    <Calc
      hint="大盤是「市值加權」：公司越大，影響越大"
      fields={[
        { key: 'w', label: '大公司佔大盤', def: 40, min: 5, max: 70, step: 1, unit: '%' },
        { key: 'a', label: '大公司今天漲跌', def: -3, min: -10, max: 10, step: 0.5, unit: '%' },
        { key: 'b', label: '其他公司平均', def: 1, min: -10, max: 10, step: 0.5, unit: '%' },
      ]}
      compute={(v) => {
        const idx = (v.w! / 100) * v.a! + (1 - v.w! / 100) * v.b!;
        return [{ label: '大盤今天約', value: pct(idx, 2), tone: idx >= 0 ? 'up' : 'down', big: true }];
      }}
      bars={(v) => [
        { label: '大公司貢獻', value: (v.w! / 100) * v.a!, color: v.a! >= 0 ? UP : DOWN, text: pct((v.w! / 100) * v.a!, 2) },
        { label: '其他公司貢獻', value: (1 - v.w! / 100) * v.b!, color: v.b! >= 0 ? UP : DOWN, text: pct((1 - v.w! / 100) * v.b!, 2) },
      ]}
      note={(v) => {
        const idx = (v.w! / 100) * v.a! + (1 - v.w! / 100) * v.b!;
        return Math.sign(idx) !== Math.sign(v.b!) && v.b! !== 0 ? '大部分公司其實是漲（或跌）的，但因為大公司權重太大，大盤反而往另一邊走。這就是「指數漲、手上的股票卻跌」常見的原因。' : '試試看把大公司權重拉高、讓它和其他公司反方向，看大盤會跟誰走。';
      }}
    />
  );
}

function CaseTaiex() {
  return (
    <CaseChart
      code="TAIEX"
      name="加權指數"
      n={250}
      build={(d) => {
        const k = (d as typeof d & { start: number }).start;
        const bars = d.bars.slice(k);
        const dates = d.dates.slice(k);
        let hi = 0;
        let lo = 0;
        bars.forEach((b, i) => {
          if (b.h > bars[hi]!.h) hi = i;
          if (b.l < bars[lo]!.l) lo = i;
        });
        const last = bars[bars.length - 1]!.c;
        return {
          chart: { bars, marks: [{ i: hi, v: bars[hi]!.h, text: `最高 ${f0(bars[hi]!.h)}`, color: UP }, { i: lo, v: bars[lo]!.l, text: `最低 ${f0(bars[lo]!.l)}`, color: DOWN, below: true }] },
          caption: (
            <>
              最近一年，加權指數最高在 {ymd(dates[hi]!)} 的 {f0(bars[hi]!.h)} 點，最低在 {ymd(dates[lo]!)} 的 {f0(bars[lo]!.l)} 點，高低差 {f1(((bars[hi]!.h - bars[lo]!.l) / bars[lo]!.l) * 100)}%。最新收盤 {f0(last)} 點。
            </>
          ),
        };
      }}
    />
  );
}

// 1-2 交易時間
function Hours() {
  return (
    <Timeline
      hint="上市、上櫃股票的一天"
      items={[
        { t: '08:30', label: '盤前', desc: '可以先掛單，還不會成交。', tone: 'mute' },
        { t: '09:00', label: '開盤', desc: '累積的委託一次撮合出開盤價。' },
        { t: '09:00–13:25', label: '盤中逐筆交易', desc: '價格對得上就馬上成交。盤中零股也在 09:00–13:30 交易。' },
        { t: '13:25–13:30', label: '收盤前集合競價', desc: '委託先累積，13:30 一次撮合出收盤價。', tone: 'warn' },
        { t: '14:00–14:30', label: '盤後定價交易', desc: '只能用今天收盤價買賣整張。' },
        { t: '13:40–14:30', label: '盤後零股', desc: '14:30 一次撮合。', tone: 'mute' },
      ]}
    />
  );
}

// 1-2 漲跌停
function LimitCalc() {
  return (
    <Calc
      hint="輸入昨天收盤價，看今天能漲跌到哪"
      fields={[{ key: 'p', label: '昨天收盤價', def: 98.5, min: 5, max: 1200, step: 0.5, unit: '元' }]}
      compute={(v) => {
        const p = v.p!;
        const upRaw = p * 1.1;
        const up = fix(Math.floor(upRaw / tick(upRaw) + 1e-9) * tick(upRaw));
        const dnRaw = p * 0.9;
        const dn = fix(Math.ceil(dnRaw / tick(dnRaw) - 1e-9) * tick(dnRaw));
        return [
          { label: '漲停價', value: `${up}`, tone: 'up' },
          { label: '跌停價', value: `${dn}`, tone: 'down' },
          { label: '這個價位的升降單位', value: `${tick(p)} 元` },
          { label: '漲停時 1 張賺', value: money((up - p) * 1000), tone: 'up' },
          { label: '跌停時 1 張賠', value: money((p - dn) * 1000), tone: 'down' },
        ];
      }}
      note={() => '漲跌停是昨收的 ±10%，再調整到該價位的升降單位（10 元以下 0.01、10～50 元 0.05、50～100 元 0.1、100～500 元 0.5、500～1000 元 1、1000 元以上 5）。'}
    />
  );
}

// 1-2 T+2 交割
function Settle() {
  const days = ['週一', '週二', '週三', '週四', '週五'];
  const [d, setD] = useState(1);
  // 往後數 k 個營業日（0＝週一；週六、週日跳過）
  const biz = (k: number) => {
    let i = d;
    while (k > 0) {
      i++;
      if (i % 7 < 5) k--;
    }
    return i;
  };
  const label = (i: number) => `${i >= 7 ? '下' : ''}${days[i % 7]}`;
  return (
    <Frame title="動手試試" hint="點一天當作成交日（假設中間沒有休市）">
      <div className="flex flex-wrap gap-1.5">
        {days.map((x, i) => (
          <button key={x} onClick={() => setD(i)} className={`min-h-10 rounded-md border px-3 text-body-sm ${d === i ? 'border-brand bg-brand text-white' : 'border-line bg-surface hover:border-brand'}`}>
            {x}成交
          </button>
        ))}
      </div>
      <ol className="mt-4 grid grid-cols-3 gap-2 text-center">
        {[
          ['T 日', label(d), '買進成交'],
          ['T+1', label(biz(1)), '等待'],
          ['T+2', label(biz(2)), '交割：錢要在交割戶'],
        ].map(([t, day, what], i) => (
          <li key={t} className={`rounded-lg border p-3 ${i === 2 ? 'border-brand bg-brand-soft' : 'border-line-soft bg-paper/50'}`}>
            <p className="num text-caption text-ink-mute">{t}</p>
            <p className="font-bold text-ink">{day}</p>
            <p className="text-caption text-ink-soft">{what}</p>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-body-sm leading-6 text-ink-soft">週末不算營業日，所以週四、週五成交，交割日會跳到下週。遇到國定假日也要再往後延。</p>
    </Frame>
  );
}

// 1-2 手續費與證交稅
function CostCalc() {
  return (
    <Calc
      hint="手續費依你的券商折扣，最低 20 元"
      fields={[
        { key: 'p', label: '買進價', def: 100, min: 5, max: 1500, step: 0.5, unit: '元' },
        { key: 'n', label: '張數', def: 1, min: 1, max: 20, step: 1, unit: '張' },
        { key: 'disc', label: '手續費折扣', def: 6, min: 1, max: 10, step: 0.5, unit: '折' },
        { key: 'tax', label: '證交稅率', def: 0.3, min: 0.1, max: 0.3, step: 0.05, unit: '%' },
      ]}
      compute={(v) => {
        const amt = v.p! * v.n! * 1000;
        const fee = Math.max(20, Math.floor(amt * 0.001425 * (v.disc! / 10)));
        const tax = Math.floor(amt * (v.tax! / 100));
        const total = fee * 2 + tax;
        const be = (amt + total) / (v.n! * 1000);
        return [
          { label: '買進手續費', value: money(fee) },
          { label: '賣出手續費', value: money(fee) },
          { label: '賣出證交稅', value: money(tax) },
          { label: '買賣一次總成本', value: `${money(total)}（${((total / amt) * 100).toFixed(3)}%）`, tone: 'warn', big: true },
          { label: '至少要漲到', value: `${be.toFixed(2)} 元才打平`, tone: 'brand', big: true },
        ];
      }}
      note={(v) => `證交稅：一般股票 0.3%、股票型 ETF 0.1%、現股當沖 0.15%（優惠有期限）。目前設定 ${v.tax}%。賣出價格不同時，實際稅與手續費會跟著變，這裡用買進價估算。`}
    />
  );
}

// 1-3 ETF 與個股：真實比較
const ETF_SET: { code: string; name: string; color: string }[] = [
  { code: '0050', name: '0050', color: BRAND },
  { code: '0056', name: '0056', color: C4 },
  { code: '2330', name: '台積電', color: C2 },
  { code: '2603', name: '長榮', color: C3 },
  { code: '2412', name: '中華電', color: C1 },
];
function CaseEtf() {
  return (
    <CaseSeries
      k="etf-compare"
      hint="最近一年，每檔都從 100 起算"
      link={{ href: '/stock/0050', label: '看 0050 的頁面' }}
      load={() => Promise.all(ETF_SET.map((s) => loadDaily(s.code, 250)))}
      build={(all) => {
        const base = all[0]!;
        if (base.dates.length < 20) return null;
        const series = all.map((d, i) => {
          const map = new Map(d.dates.map((x, j) => [x, d.bars[j]!.c]));
          const first = map.get(base.dates[0]!) ?? d.bars[0]!.c;
          return { name: ETF_SET[i]!.name, color: ETF_SET[i]!.color, values: base.dates.map((x) => (map.has(x) ? (map.get(x)! / first) * 100 : null)) };
        });
        const ret = series.map((s) => ({ name: s.name, r: (s.values.filter((v): v is number => v !== null).at(-1) ?? 100) - 100 }));
        const stocks = ret.slice(2).sort((a, b) => b.r - a.r);
        return {
          labels: base.dates.map(ymd),
          series,
          refs: [{ v: 100, color: MUTE }],
          caption: (
            <>
              這一年：0050 {pct(ret[0]!.r)}、0056 {pct(ret[1]!.r)}；個股裡最好的是{stocks[0]!.name} {pct(stocks[0]!.r)}，最差的是{stocks.at(-1)!.name} {pct(stocks.at(-1)!.r)}。ETF 一次買進一籃子股票，結果落在中間，不太會是最好、也不太會是最差；個股的好壞差距大得多。
            </>
          ),
        };
      }}
    />
  );
}

// 1-3 風險：虧損和回本
function LossRecover() {
  return (
    <Calc
      hint="跌下去容易、漲回來難"
      fields={[{ key: 'x', label: '先虧損', def: 30, min: 5, max: 90, step: 5, unit: '%' }]}
      compute={(v) => {
        const need = (v.x! / (100 - v.x!)) * 100;
        return [
          { label: '100 萬剩下', value: `${f0(100 - v.x!)} 萬`, tone: 'down' },
          { label: '要回本得再漲', value: `${f1(need)}%`, tone: 'up' },
        ];
      }}
      bars={(v) =>
        [10, 20, 30, 50, 70].concat(v.x!).sort((a, b) => a - b).filter((x, i, a) => a.indexOf(x) === i).map((x) => ({ label: `虧 ${x}%`, value: (x / (100 - x)) * 100, color: x === v.x ? WARN : 'rgb(var(--line-strong))', text: `要漲 ${f0((x / (100 - x)) * 100)}%` }))
      }
      note={(v) => `虧 ${v.x}% 之後，要漲 ${f1((v.x! / (100 - v.x!)) * 100)}% 才回到原點。所以控制虧損，比追求大賺更重要。`}
    />
  );
}

export function Compound() {
  return (
    <Calc
      hint="時間越長，複利的差距越大"
      fields={[
        { key: 'm', label: '一開始投入', def: 10, min: 1, max: 100, step: 1, unit: '萬' },
        { key: 'r', label: '平均年報酬', def: 6, min: 0, max: 15, step: 0.5, unit: '%' },
        { key: 'y', label: '放幾年', def: 20, min: 1, max: 40, step: 1, unit: '年' },
      ]}
      compute={(v) => {
        const end = v.m! * (1 + v.r! / 100) ** v.y!;
        return [
          { label: `${v.y} 年後`, value: `${f1(end)} 萬`, tone: 'up', big: true },
          { label: '本金', value: `${f1(v.m!)} 萬` },
          { label: '賺到的部分', value: `${f1(end - v.m!)} 萬`, tone: 'up' },
        ];
      }}
      bars={(v) => [5, 10, 20, 30].filter((y) => y <= Math.max(30, v.y!)).map((y) => ({ label: `${y} 年`, value: v.m! * (1 + v.r! / 100) ** y, color: y === v.y ? BRAND : 'rgb(var(--line-strong))', text: `${f1(v.m! * (1 + v.r! / 100) ** y)} 萬` }))}
      note={() => '平均年報酬只是假設，實際每年有好有壞，也可能虧損。複利的重點是「時間」和「不要大賠」。'}
    />
  );
}

// 2-1 官方網站
function SourceQuiz() {
  return (
    <ChoiceQuiz
      cols={1}
      items={[
        { q: '想知道昨天外資買賣台積電多少張，最原始的來源是？', options: ['臺灣證券交易所', '公開資訊觀測站', '臺灣集中保管結算所'], answer: 0, why: '三大法人買賣超是證交所（上市）與櫃買中心（上櫃）每天收盤後公布的。' },
        { q: '聽說某公司接了大訂單，想看公司自己怎麼說？', options: ['新聞網站', '公開資訊觀測站的重大訊息', '臺灣期貨交易所'], answer: 1, why: '重大訊息一定公告在公開資訊觀測站，可以對照新聞有沒有誇大。' },
        { q: '想看大戶（持股 1,000 張以上）的比例是不是變多？', options: ['臺灣集中保管結算所', '中央銀行', '臺灣證券交易所'], answer: 0, why: '集保戶股權分散表由集保結算所每週公布。' },
        { q: '想看選擇權的 Put/Call Ratio？', options: ['公開資訊觀測站', '證券櫃檯買賣中心', '臺灣期貨交易所'], answer: 2, why: '期貨與選擇權的資料由期交所公布。' },
      ]}
    />
  );
}

function MopsSteps() {
  return (
    <Steps
      hint="遇到消息時的查證順序"
      items={[
        { title: '看到新聞', desc: '標題常會簡化或放大。' },
        { title: '查重大訊息', desc: '用代號查公司本身的公告或澄清。' },
        { title: '對照數字', desc: '看月營收、財報有沒有反映。' },
        { title: '再做判斷', desc: '公司的展望也只是公司的看法。' },
      ]}
    />
  );
}

function MacroSourceQuiz() {
  return (
    <ChoiceQuiz
      cols={1}
      items={[
        { q: '景氣燈號（景氣對策信號）是誰公布的？', options: ['中央銀行', '國家發展委員會', '行政院主計總處'], answer: 1, why: '國發會每月公布景氣對策信號。' },
        { q: '美國非農就業與 CPI 是誰公布的？', options: ['美國勞工統計局（BLS）', '聯準會（Fed）', '美國財政部'], answer: 0, why: 'BLS 公布就業與物價數據；Fed 公布的是利率決策。' },
        { q: '台灣的政策利率在哪裡看？', options: ['國發會', '財政部', '中央銀行理監事會'], answer: 2, why: '央行理監事會通常每季開會一次（3、6、9、12 月），會後宣布利率決策。' },
      ]}
    />
  );
}

// 2-2 公布時程：真實的接下來幾場
function CaseUpcoming() {
  return (
    <CaseCustom
      k="upcoming"
      hint="網站行事曆裡，接下來的重要數據"
      link={{ href: '/calendar', label: '打開行事曆' }}
      load={() => loadRows<{ title: string; release_at: string; importance: number; country: string }>('upcoming', () => supabase.from('macro_events').select('title, release_at, importance, country').gte('release_at', new Date().toISOString()).gte('importance', 3).order('release_at').limit(6))}
      render={(rows) =>
        rows.length === 0 ? (
          <p className="text-body-sm text-ink-mute">最近沒有排定的重要數據。</p>
        ) : (
          <ol className="divide-y divide-line-soft">
            {rows.map((r) => {
              const t = new Date(r.release_at);
              const d = new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', weekday: 'short' }).format(t);
              return (
                <li key={r.title + r.release_at} className="flex items-baseline gap-3 py-2 text-body-sm">
                  <span className="num w-24 shrink-0 font-medium text-ink">{d}</span>
                  <span className="text-ink">{r.title}</span>
                </li>
              );
            })}
          </ol>
        )
      }
    />
  );
}

export const BASICS: Record<string, () => React.ReactNode> = {
  'case-own-2330': CaseOwn,
  'return-calc': ReturnCalc,
  'market-compare': MarketCompare,
  'index-weight': IndexWeight,
  'case-taiex': CaseTaiex,
  'hours-timeline': Hours,
  'limit-calc': LimitCalc,
  'settle-t2': Settle,
  'cost-calc': CostCalc,
  'case-etf': CaseEtf,
  'loss-recover': LossRecover,
  compound: Compound,
  'source-quiz': SourceQuiz,
  'mops-steps': MopsSteps,
  'macro-source-quiz': MacroSourceQuiz,
  'case-upcoming': CaseUpcoming,
};
