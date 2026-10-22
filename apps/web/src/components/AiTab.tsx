'use client';

import { useState } from 'react';
import { INDUSTRY_NAMES, buildIndustryBrief, buildMarketBrief, buildPeerTable, buildStockBrief, buildTradeBrief, decodeHeat, US_INDICES, type HeatRow, type Signal } from '@zys/shared';
import { fetchAllRows } from '@/lib/fetchAll';
import { supabase } from '@/lib/supabase/client';
import type { ChartData } from '@/lib/useChartData';
import type { ChipData } from '@/lib/useChipData';
import type { FundamentalData } from '@/lib/useFundamentalData';

interface LayerResult {
  content: string;
  cached: boolean;
}
type Sections = Partial<Record<'market' | 'industry' | 'stock', LayerResult>>;

const industryCodeOf = (name: string | null) => (name ? (Object.entries(INDUSTRY_NAMES).find(([, v]) => v === name)?.[0] ?? null) : null);
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));
type Wait = (status: string, runner: boolean | undefined) => void;

/** 排進佇列,再每 3 秒問一次進度,直到分析程式(手機或電腦上的 Claude Code)把結果寫回來 */
async function callApi(payload: { key: string } & Record<string, unknown>, onWait: Wait): Promise<LayerResult> {
  const res = await fetch('/api/ai-analysis', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
  const j = (await res.json().catch(() => ({}))) as { status?: string; content?: string; cached?: boolean; message?: string; runner?: boolean };
  if (!res.ok) throw new Error(j.message ?? `分析失敗(${res.status})`);
  if (j.status === 'done' && j.content) return { content: j.content, cached: Boolean(j.cached) };
  onWait(j.status ?? 'pending', j.runner);

  const started = Date.now();
  for (;;) {
    await sleep(3000);
    if (Date.now() - started > 8 * 60_000) throw new Error('等待超過 8 分鐘,分析程式可能沒有在執行。請確認手機上的 App 開關是開的,稍後再按一次。');
    const r = await fetch(`/api/ai-analysis?key=${encodeURIComponent(payload.key)}`);
    const g = (await r.json().catch(() => ({}))) as { status?: string; content?: string; message?: string; runner?: boolean };
    if (g.status === 'done' && g.content) return { content: g.content, cached: false };
    if (g.status === 'error') throw new Error(g.message ?? 'AI 處理失敗');
    onWait(g.status ?? 'pending', g.runner);
  }
}

/** 大盤資料(和總體經濟頁同一批表)→ 摘要文字,以及大盤最新資料日(當快取鍵) */
async function loadMarketBrief(): Promise<{ brief: string; date: string }> {
  const from = new Date(Date.now() - 40 * 86_400_000).toISOString();
  const [idx, fut, pcr, inst, ev, ...us] = await Promise.all([
    supabase.from('index_daily').select('date, close').order('date', { ascending: false }).limit(80),
    supabase.from('futures_daily').select('trade_date, session, close').eq('contract', 'TX').order('trade_date', { ascending: false }).limit(12),
    supabase.from('options_pcr').select('trade_date, pcr_volume, pcr_oi').order('trade_date', { ascending: false }).limit(10),
    supabase.from('futures_institutional').select('trade_date, investor, net_oi').eq('contract', 'TX').order('trade_date', { ascending: false }).limit(9),
    supabase.from('macro_events').select('title, release_at, actual, previous, unit').gte('release_at', from).not('actual', 'is', null).order('release_at', { ascending: false }).limit(10),
    ...US_INDICES.map((i) => supabase.from('us_index_daily').select('date, close').eq('symbol', i.key).order('date', { ascending: false }).limit(12)),
  ]);
  const index = (idx.data ?? []).map((r) => ({ date: r.date as string, close: Number(r.close) })).reverse();
  if (index.length === 0) throw new Error('沒有加權指數資料,無法產生大盤分析');
  const usMap: Record<string, { date: string; close: number }[]> = {};
  US_INDICES.forEach((i, k) => {
    usMap[i.key] = (us[k]!.data ?? []).map((r) => ({ date: r.date as string, close: Number(r.close) })).reverse();
  });
  const brief = buildMarketBrief({
    index,
    futures: (fut.data ?? []).map((r) => ({ trade_date: r.trade_date as string, session: r.session as 'day' | 'night', close: num(r.close) })),
    pcr: (pcr.data ?? []).map((r) => ({ trade_date: r.trade_date as string, pcr_volume: num(r.pcr_volume), pcr_oi: num(r.pcr_oi) })),
    inst: (inst.data ?? []).map((r) => ({ trade_date: r.trade_date as string, investor: r.investor as 'foreign' | 'trust' | 'dealer', net_oi: num(r.net_oi) })),
    us: usMap,
    events: (ev.data ?? []).map((r) => ({ title: r.title as string, release_at: r.release_at as string, actual: num(r.actual), previous: num(r.previous), unit: (r.unit as string | null) ?? null })),
  });
  return { brief, date: index.at(-1)!.date };
}

async function loadIndustryBrief(industryName: string | null): Promise<string | null> {
  const code = industryCodeOf(industryName);
  if (!code) return null;
  const { data } = await supabase.from('market_heatmap').select('date, stocks').order('date', { ascending: false }).limit(1);
  const row = data?.[0];
  if (!row) return null;
  return buildIndustryBrief(decodeHeat(row.stocks as HeatRow[]), code, row.date as string);
}

/** 同業(同產業中成交金額最大的幾檔)加上使用者指定的比較股票 */
async function loadPeerTable(code: string, name: string, industryName: string | null, selfBars: ChartData['bars'], extra: string[]) {
  const same = industryName
    ? await fetchAllRows<{ code: string; name: string }>((a, b) => supabase.from('stocks').select('code, name').eq('industry', industryName).eq('is_active', true).order('code').range(a, b))
    : [];
  const lastDate = selfBars.at(-1)?.date;
  let ranked: string[] = [];
  if (lastDate && same.length > 0) {
    const codes = same.map((s) => s.code).filter((c) => c !== code);
    const turnover: { code: string; v: number }[] = [];
    for (let i = 0; i < codes.length; i += 200) {
      const { data } = await supabase.from('daily_bars').select('code, close, volume').eq('date', lastDate).in('code', codes.slice(i, i + 200));
      for (const r of data ?? []) turnover.push({ code: r.code as string, v: Number(r.close) * Number(r.volume) });
    }
    ranked = turnover.sort((a, b) => b.v - a.v).slice(0, 12).map((t) => t.code);
  }
  const wanted = [...new Set([...ranked, ...extra.filter((c) => c !== code)])];
  if (wanted.length === 0) return { table: '', peers: [] as { code: string; name: string }[] };

  const names = new Map(same.map((s) => [s.code, s.name]));
  const missing = wanted.filter((c) => !names.has(c));
  if (missing.length) {
    const { data } = await supabase.from('stocks').select('code, name').in('code', missing);
    for (const s of data ?? []) names.set(s.code as string, s.name as string);
  }
  const cutoff = new Date(Date.now() - 130 * 86_400_000).toISOString().slice(0, 10);
  const rows = await fetchAllRows<{ code: string; date: string; open: number; high: number; low: number; close: number; volume: number }>((a, b) =>
    supabase.from('daily_bars').select('code, date, open, high, low, close, volume').in('code', wanted).gte('date', cutoff).order('code').order('date').range(a, b),
  );
  const by = new Map<string, ChartData['bars']>();
  for (const r of rows) {
    const list = by.get(r.code) ?? [];
    list.push({ date: r.date, open: Number(r.open), high: Number(r.high), low: Number(r.low), close: Number(r.close), volume: Number(r.volume) });
    by.set(r.code, list);
  }
  const inIndustry = new Set(ranked);
  const peers = wanted
    .filter((c) => by.has(c))
    .map((c) => ({ code: c, name: names.get(c) ?? c, bars: by.get(c)!, sameIndustry: inIndustry.has(c) }));
  return { table: buildPeerTable({ code, name, bars: selfBars }, peers), peers: peers.map((p) => ({ code: p.code, name: p.name })) };
}

function Rich({ text }: { text: string }) {
  const blocks = text.split('\n');
  return (
    <div className="space-y-2 text-sm leading-relaxed">
      {blocks.map((line, i) => {
        const t = line.trim();
        if (!t) return null;
        if (t.startsWith('## ')) return <h3 key={i} className="pt-2 text-base font-bold text-ink">{t.slice(3)}</h3>;
        if (/^[-*•]\s/.test(t) || /^\d+[.、]\s/.test(t)) return <p key={i} className="pl-4 text-ink-soft">{t}</p>;
        return <p key={i} className="text-ink-soft">{t.replace(/\*\*/g, '')}</p>;
      })}
    </div>
  );
}

const STEPS = ['大盤', '產業', '個股與總結'] as const;

/**
 * AI 分析分頁:由大到小解讀(大盤 → 產業 → 個股 → 總結)。
 * 數據都是程式算好的,整理成摘要再交給 AI 推理;大盤與產業層每天只產生一次、所有人共用(快取),個股層每檔每天一次。
 */
export function AiTab({ code, name, industry, chart, chips, fund }: { code: string; name: string; industry: string | null; chart: ChartData | null; chips: ChipData | null; fund: FundamentalData | null }) {
  const [sections, setSections] = useState<Sections>({});
  const [step, setStep] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [extra, setExtra] = useState('');
  const [wait, setWait] = useState<{ status: string; runner?: boolean } | null>(null);
  const onWait: Wait = (status, runner) => setWait({ status, runner });

  const run = async (force: boolean) => {
    if (!chart || chart.bars.length === 0) {
      setError('這檔還沒有日 K 資料,無法分析。');
      return;
    }
    setError(null);
    setSections({});
    try {
      // 1. 大盤
      setStep(0);
      const m = await loadMarketBrief();
      const market = await callApi({ layer: 'market', key: `market:${m.date}`, brief: m.brief, force }, onWait);
      setSections((s) => ({ ...s, market }));

      // 2. 產業
      setStep(1);
      const ib = await loadIndustryBrief(industry);
      let industryRes: LayerResult | undefined;
      if (ib) {
        industryRes = await callApi({ layer: 'industry', key: `industry:${m.date}:${industryCodeOf(industry)}`, brief: ib, context: market.content, force }, onWait);
        setSections((s) => ({ ...s, industry: industryRes }));
      }

      // 3. 個股 + 總結
      setStep(2);
      const extraCodes = [...new Set(extra.split(/[\s,、]+/).filter((c) => /^\d{4}$/.test(c)))].sort();
      const peer = await loadPeerTable(code, name, industry, chart.bars, extraCodes);
      const signals: Signal[] = [...chart.signals, ...(chips?.signals ?? []), ...(fund?.signals ?? [])];
      const stockBrief = [
        buildStockBrief({
          code,
          name,
          industry,
          bars: chart.bars,
          ind: chart.ind.at(-1) ?? null,
          signals: signals.map((s) => ({ category: s.category, name: s.name, direction: s.direction, strength: s.strength })),
          chip: chips?.summary ?? null,
          fund: fund
            ? {
                pe: fund.latest?.pe ?? null,
                pb: fund.latest?.pb ?? null,
                dividendYield: fund.latest?.dividendYield ?? null,
                peRank: fund.target.peRank,
                epsTtm: fund.target.epsTtm,
                targetLow: fund.target.low,
                targetMid: fund.target.mid,
                targetHigh: fund.target.high,
                revenue: fund.revenue.map((r) => ({ yearMonth: r.yearMonth, yoy: r.yoy })),
                eps: fund.eps.map((e) => ({ yearQuarter: e.yearQuarter, eps: e.eps })),
              }
            : null,
        }),
        peer.table,
      ]
        .filter(Boolean)
        .join('\n\n');
      const stock = await callApi({
        layer: 'stock',
        key: `stock:${chart.bars.at(-1)!.date}:${code}${extraCodes.length ? `:${extraCodes.join('-')}` : ''}`,
        brief: stockBrief,
        context: [market.content, industryRes?.content].filter(Boolean).join('\n\n'),
        keywords: [name, code, ...(industry ? [industry] : []), ...peer.peers.slice(0, 6).map((p) => p.name)],
        codes: [code, ...peer.peers.map((p) => p.code)],
        force,
      }, onWait);
      setSections((s) => ({ ...s, stock }));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setStep(null);
      setWait(null);
    }
  };

  const running = step !== null;
  const done = Object.values(sections);
  const allCached = done.length > 0 && done.every((d) => d.cached);

  return (
    <div className="space-y-4">
      <section className="card space-y-3 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">AI 分析:{name}</h2>
            <p className="mt-1 text-sm text-ink-soft">由大到小:大盤 → 產業 → 個股 → 總結。數據由程式算好,AI 只負責解讀,不給買賣建議,而是留下值得思考的問題。</p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => run(false)} disabled={running || !chart} className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
              {running ? `分析中:${STEPS[step!]}…` : done.length ? '重新讀取' : '產生分析'}
            </button>
            {done.length > 0 && !running && (
              <button onClick={() => run(true)} className="rounded-md border border-line bg-white px-3 py-2 text-sm text-ink-soft hover:bg-paper" title="忽略今天的快取、重新請 AI 分析(會花費額外 token)">
                強制重寫
              </button>
            )}
          </div>
        </div>
        <label className="flex flex-wrap items-center gap-2 text-sm text-ink-soft">
          加入比較股票(選填):
          <input value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="例如 2002 2014(代號用空白或逗號隔開)" className="w-72 rounded-md border border-line px-2 py-1 text-sm" disabled={running} />
          <span className="text-xs text-ink-faint">可放不同產業但你覺得有關聯的股票</span>
        </label>
        <p className="text-xs text-ink-faint">同一天同一對象只會呼叫一次 AI,之後直接讀今天的結果(不花 token)。</p>
      </section>

      {error && <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">{error}</p>}

      {running && (
        <div className="space-y-1 text-sm text-ink-faint">
          <p>進度:{STEPS.map((s, i) => (i < step! ? `✓${s}` : i === step ? `▶${s}` : s)).join(' → ')}(每層約 30 秒到 2 分鐘,視手機處理速度)</p>
          {wait && <p>{wait.status === 'running' ? '手機正在處理這一層…' : '已排隊,等待手機處理…'}</p>}
          {wait && wait.runner === false && <p className="text-amber-700">分析程式目前沒有在執行:請打開手機「證研社報價」App 的開關(或在電腦執行 npm run ai-runner)。</p>}
        </div>
      )}

      {(['market', 'industry', 'stock'] as const).map((k) =>
        sections[k] ? (
          <section key={k} className="card p-5">
            <Rich text={sections[k]!.content} />
          </section>
        ) : null,
      )}

      {done.length > 0 && (
        <p className="text-xs text-ink-faint">
          {allCached ? '本頁內容來自今天的快取。' : ''}本內容由 AI 依程式算出的數據與公開新聞標題、公司公告整理,只供學習,不構成投資建議;AI 可能出錯或遺漏,請回頭對照上面各分頁的數據與原始新聞。熱力圖與產業排名目前只含上市股。
        </p>
      )}

      <TradePointsPanel code={code} name={name} industry={industry} chart={chart} chips={chips} fund={fund} />
    </div>
  );
}

/**
 * 買賣點分析(試作):程式先把各技術指標指出的價位算好(均線、布林、KD、MACD、RSI、ATR、支撐壓力、通道、斐波那契與匯聚區),
 * 再請 AI 依這些數字寫出「哪個指標在哪個價位買入、賣出、止損」與綜合判斷。價位只能取自程式算好的資料。
 */
function TradePointsPanel({ code, name, industry, chart, chips, fund }: { code: string; name: string; industry: string | null; chart: ChartData | null; chips: ChipData | null; fund: FundamentalData | null }) {
  const [res, setRes] = useState<LayerResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [wait, setWait] = useState<{ status: string; runner?: boolean } | null>(null);

  const run = async (force: boolean) => {
    if (!chart || chart.bars.length < 30) {
      setErr('這檔的日 K 資料不足 30 個交易日,無法計算。');
      return;
    }
    setErr(null);
    setRes(null);
    setBusy(true);
    try {
      // 籌碼與估值的摘要行沿用個股摘要的寫法,附在價位資料後面
      const stockBrief = buildStockBrief({
        code,
        name,
        industry,
        bars: chart.bars,
        ind: null,
        signals: [],
        chip: chips?.summary ?? null,
        fund: fund
          ? {
              pe: fund.latest?.pe ?? null,
              pb: fund.latest?.pb ?? null,
              dividendYield: fund.latest?.dividendYield ?? null,
              peRank: fund.target.peRank,
              epsTtm: fund.target.epsTtm,
              targetLow: fund.target.low,
              targetMid: fund.target.mid,
              targetHigh: fund.target.high,
              revenue: [],
              eps: [],
            }
          : null,
      });
      const extra = stockBrief.split('\n').filter((l) => /^(籌碼|估值|本益比河流圖)/.test(l));
      const brief = buildTradeBrief({ code, name, bars: chart.bars, ind: chart.ind, extraLines: extra });
      const r = await callApi({ layer: 'trade', key: `trade:${chart.bars.at(-1)!.date}:${code}`, brief, force }, (status, runner) => setWait({ status, runner }));
      setRes(r);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      setWait(null);
    }
  };

  return (
    <section className="card space-y-3 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">買賣點分析(試作)</h2>
          <p className="mt-1 text-sm text-ink-soft">
            綜合均線、布林通道、KD、MACD、RSI、支撐壓力、趨勢通道與斐波那契,列出各指標的買入、賣出、止損價位,最後給綜合判斷。價位都是程式依技術分析規則算好的,AI 只負責整理與推演,不是預測。
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => run(false)} disabled={busy || !chart} className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
            {busy ? '分析中…' : res ? '重新讀取' : '產生買賣點分析'}
          </button>
          {res && !busy && (
            <button onClick={() => run(true)} className="rounded-md border border-line bg-white px-3 py-2 text-sm text-ink-soft hover:bg-paper" title="忽略今天的快取、重新請 AI 分析">
              強制重寫
            </button>
          )}
        </div>
      </div>
      {busy && (
        <div className="space-y-1 text-sm text-ink-faint">
          <p>{wait?.status === 'running' ? 'AI 正在推演(約 1 分鐘)…' : '已排隊,等待處理…'}</p>
          {wait && wait.runner === false && <p className="text-amber-700">分析程式目前沒有在執行(電腦要開著並執行 npm run ai-runner)。</p>}
        </div>
      )}
      {err && <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">{err}</p>}
      {res && (
        <div className="rounded-md border border-line/70 p-4">
          <Rich text={res.content} />
          <p className="mt-3 text-xs text-ink-faint">{res.cached ? '來自今天的快取。' : ''}價位是依技術分析規則推算的條件式參考,不是預測,也不構成投資建議;AI 可能出錯,請對照上方各分頁的指標數值。</p>
        </div>
      )}
    </section>
  );
}
