'use client';

import { useCallback, useEffect, useState } from 'react';
import { REL_VERSION, US_INDICES, buildGlobalSection, buildRelativeSection, buildStockBrief, type Signal } from '@zys/shared';
import { fmtYmd } from '@/lib/format';
import { supabase } from '@/lib/supabase/client';
import type { ChartData } from '@/lib/useChartData';
import type { ChipData } from '@/lib/useChipData';
import type { FundamentalData } from '@/lib/useFundamentalData';

interface Result {
  content: string;
  cached: boolean;
}
interface Qa {
  id: number;
  code: string;
  name: string;
  question: string;
  source: string | null;
  answer: string;
  day: string;
}

const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));
type Wait = (status: string, runner: boolean | undefined) => void;

/** 排進佇列,再每 3 秒問一次進度,直到分析程式(電腦上的 Claude Code)把結果寫回來 */
async function callApi(payload: { key: string } & Record<string, unknown>, onWait: Wait, onUsage: (used: number, limit: number) => void): Promise<Result> {
  const res = await fetch('/api/ai-analysis', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
  const j = (await res.json().catch(() => ({}))) as { status?: string; content?: string; cached?: boolean; message?: string; runner?: boolean; key?: string; used?: number; limit?: number };
  if (!res.ok) throw new Error(j.message ?? `分析失敗(${res.status})`);
  if (typeof j.used === 'number' && typeof j.limit === 'number') onUsage(j.used, j.limit);
  if (j.status === 'done' && j.content) return { content: j.content, cached: Boolean(j.cached) };
  onWait(j.status ?? 'pending', j.runner);
  const key = j.key ?? payload.key;

  const started = Date.now();
  for (;;) {
    await sleep(3000);
    if (Date.now() - started > 8 * 60_000) throw new Error('等待超過 8 分鐘,分析程式可能沒有在執行。請確認管理員的電腦有開機並執行分析程式,稍後再按一次。');
    const r = await fetch(`/api/ai-analysis?key=${encodeURIComponent(key)}`);
    const g = (await r.json().catch(() => ({}))) as { status?: string; content?: string; message?: string; runner?: boolean };
    if (g.status === 'done' && g.content) return { content: g.content, cached: false };
    if (g.status === 'error') throw new Error(g.message ?? 'AI 處理失敗');
    onWait(g.status ?? 'pending', g.runner);
  }
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

/** 為「相對大盤」分析多讀幾組資料:加權指數、股本、集保大戶、當沖與借券、大盤外資與融資 */
async function loadExtras(code: string, chips: ChipData | null, lastClose: number | null) {
  const since = new Date(Date.now() - 21 * 86_400_000).toISOString();
  const [idx, basic, hold, dt, sbl, flows, margin, ...glob] = await Promise.all([
    supabase.from('index_daily').select('date, close').order('date', { ascending: false }).limit(130),
    supabase.from('company_basic').select('capital, issued_shares').eq('stock_id', code).maybeSingle(),
    supabase.from('holders_weekly').select('data_date, big1000, big400, holders').eq('code', code).order('data_date', { ascending: false }).limit(8),
    supabase.from('daytrade_daily').select('date, shares').eq('code', code).order('date', { ascending: false }).limit(25),
    supabase.from('sbl_daily').select('date, balance').eq('code', code).order('date', { ascending: false }).limit(5),
    supabase.from('market_flows').select('date, net').eq('investor', 'foreign').order('date', { ascending: false }).limit(20),
    supabase.from('market_margin').select('date, margin_amount_k').order('date', { ascending: false }).limit(260),
    supabase.from('commodity_daily').select('date, close').eq('symbol', 'usdtwd').order('date', { ascending: false }).limit(8),
    supabase.from('futures_daily').select('trade_date, close').eq('contract', 'TX').eq('session', 'day').order('trade_date', { ascending: false }).limit(3),
    supabase.from('macro_events').select('title, release_at, actual, previous, unit').gte('release_at', since).not('actual', 'is', null).order('release_at', { ascending: false }).limit(6),
    ...US_INDICES.map((i) => supabase.from('us_index_daily').select('date, close').eq('symbol', i.key).order('date', { ascending: false }).limit(7)),
  ]);
  const [fxRes, futRes, macroRes, ...usRes] = glob;
  const idxBars = (idx.data ?? []).map((r) => ({ date: r.date as string, close: Number(r.close) })).reverse();
  if (idxBars.length === 0) throw new Error('沒有加權指數資料,無法比較大盤');
  const capital = num(basic.data?.capital);
  const shares = num(basic.data?.issued_shares);
  const holders = (hold.data ?? []).map((r) => ({ date: r.data_date as string, big1000: Number(r.big1000), big400: Number(r.big400), holders: Number(r.holders) })).reverse();
  const volume = chips?.volume ?? new Map<string, number>();
  const dayTrade = (dt.data ?? [])
    .map((r) => {
      const v = volume.get(r.date as string);
      return v && v > 0 ? { date: r.date as string, pct: Math.min(100, (Number(r.shares) / 1000 / v) * 100) } : null;
    })
    .filter((x): x is { date: string; pct: number } => x !== null)
    .reverse();
  const sblRows = (sbl.data ?? []).map((r) => ({ date: r.date as string, balanceLots: Math.round(Number(r.balance) / 1000) })).reverse();
  const fl = (flows.data ?? []).map((r) => Number(r.net) / 1e8);
  const mg = (margin.data ?? []).map((r) => Number(r.margin_amount_k) / 1e5).reverse();
  const mgLast = mg.at(-1) ?? null;
  const marginPos = mgLast !== null && mg.length >= 60 ? Math.round((mg.filter((x) => x <= mgLast).length / mg.length) * 100) : null;
  // 國際與總體背景:美股、匯率、台指期基差、近期美國經濟數據
  const spotByDate = new Map(idxBars.map((b) => [b.date, b.close]));
  const futRow = (futRes!.data ?? []).map((r) => ({ date: r.trade_date as string, close: Number(r.close) })).find((r) => spotByDate.has(r.date));
  const globalText = buildGlobalSection({
    us: US_INDICES.map((i, k) => ({ name: i.name, rows: (usRes[k]!.data ?? []).map((r) => ({ date: r.date as string, close: Number(r.close) })).reverse() })),
    fx: (fxRes!.data ?? []).map((r) => ({ date: r.date as string, close: Number(r.close) })).reverse(),
    basis: futRow ? { date: futRow.date, fut: futRow.close, spot: spotByDate.get(futRow.date)! } : null,
    macro: (macroRes!.data ?? []).map((r) => ({ title: r.title as string, date: (r.release_at as string).slice(0, 10), actual: r.actual === null ? null : String(r.actual), previous: r.previous === null ? null : String(r.previous), unit: (r.unit as string | null) ?? null })),
  });
  return {
    globalText,
    idxBars,
    capitalYi: capital === null ? null : capital / 1e8,
    marketCapYi: shares !== null && lastClose !== null ? (shares * lastClose) / 1e8 : null,
    holders,
    dayTrade,
    sbl: sblRows,
    market: { foreignTodayYi: fl[0] ?? null, foreign20Yi: fl.length ? fl.reduce((a, b) => a + b, 0) : null, marginAmountYi: mgLast, marginPos },
  };
}

function Rich({ text }: { text: string }) {
  const blocks = text.split('\n');
  return (
    <div className="space-y-3 text-[15px] leading-7">
      {blocks.map((line, i) => {
        const t = line.trim();
        if (!t) return null;
        if (t.startsWith('## ')) return <h3 key={i} className="pt-3 text-lg font-bold text-ink">{t.slice(3)}</h3>;
        if (/^[-*•]\s/.test(t) || /^\d+[.、]\s/.test(t)) return <p key={i} className="pl-4 text-ink">{t}</p>;
        return <p key={i} className="text-ink">{t.replace(/\*\*/g, '')}</p>;
      })}
    </div>
  );
}

/**
 * AI 分析分頁:以這一檔為主角,說明今天大盤對它的影響與它相對大盤的強弱,
 * 依序從技術面、籌碼面看到估值與股本結構。數字都由程式算好,AI 只負責整理與解讀,不給買賣建議;新聞只當背景,不用來解釋漲跌。
 * 可以輸入自己想問的問題(留空就是一般分析,同一天同一檔全社共用);客製問題每人每天有次數上限,問過的問題會收進「大家問過的問題」。
 */
export function AiTab({ code, name, industry, chart, chips, fund }: { code: string; name: string; industry: string | null; chart: ChartData | null; chips: ChipData | null; fund: FundamentalData | null }) {
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState<{ status: string; runner?: boolean } | null>(null);
  const [question, setQuestion] = useState('');
  const [source, setSource] = useState('');
  const [usage, setUsage] = useState<{ used: number; limit: number; unlimited?: boolean } | null>(null);
  const [qa, setQa] = useState<Qa[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [asked, setAsked] = useState<string>('');

  const loadList = useCallback(async () => {
    const r = await fetch('/api/ai-analysis?code=all');
    if (!r.ok) return;
    const j = (await r.json()) as { used: number; limit: number; unlimited?: boolean; questions: Qa[] };
    setUsage({ used: j.used, limit: j.limit, unlimited: j.unlimited });
    setQa(j.questions);
  }, []);

  useEffect(() => {
    void loadList();
    void (async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return;
      const { data } = await supabase.from('profiles').select('role').eq('id', auth.user.id).maybeSingle();
      setIsAdmin(data?.role === 'admin');
    })();
  }, [loadList]);

  // 離開頁面再回來:今天這檔的一般分析如果已經做好(或還在處理中),自動接回來顯示,不必再按一次
  const lastDate = chart?.bars.at(-1)?.date ?? null;
  useEffect(() => {
    if (!lastDate) return;
    let alive = true;
    void (async () => {
      const key = `rel${REL_VERSION}:${lastDate}:${code}`;
      const started = Date.now();
      for (;;) {
        const r = await fetch(`/api/ai-analysis?key=${encodeURIComponent(key)}`);
        if (!alive || !r.ok) return;
        const g = (await r.json().catch(() => ({}))) as { status?: string; content?: string };
        if (g.status === 'done' && g.content) {
          setResult((cur) => cur ?? { content: g.content!, cached: true });
          return;
        }
        if ((g.status !== 'pending' && g.status !== 'running') || Date.now() - started > 8 * 60_000) return;
        setBusy(true);
        setWait({ status: g.status });
        await sleep(3000);
      }
    })().finally(() => {
      if (alive) {
        setBusy(false);
        setWait(null);
      }
    });
    return () => {
      alive = false;
    };
  }, [lastDate, code]);

  const run = async (force: boolean) => {
    if (!chart || chart.bars.length < 30) {
      setError('這檔的日 K 資料不足 30 個交易日,無法分析。');
      return;
    }
    setError(null);
    setResult(null);
    setBusy(true);
    const q = question.trim();
    setAsked(q);
    try {
      const last = chart.bars.at(-1)!;
      const ex = await loadExtras(code, chips, last.close);
      const signals: Signal[] = [...chart.signals, ...(chips?.signals ?? []), ...(fund?.signals ?? [])];
      const stockBrief = buildStockBrief({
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
      });
      const rel = buildRelativeSection({ code, name, bars: chart.bars, idxBars: ex.idxBars, capitalYi: ex.capitalYi, marketCapYi: ex.marketCapYi, holders: ex.holders, dayTrade: ex.dayTrade, sbl: ex.sbl, market: ex.market });
      const r = await callApi(
        {
          layer: 'rel',
          key: `rel${REL_VERSION}:${last.date}:${code}`,
          brief: [rel, ex.globalText, stockBrief].filter(Boolean).join('\n\n'),
          keywords: [name, code, ...(industry ? [industry] : [])],
          codes: [code],
          question: q || undefined,
          source: q ? source.trim() || undefined : undefined,
          force,
        },
        (status, runner) => setWait({ status, runner }),
        (used, limit) => setUsage((u) => ({ used, limit, unlimited: u?.unlimited })),
      );
      setResult(r);
      void loadList();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      void loadList();
    } finally {
      setBusy(false);
      setWait(null);
    }
  };

  const hide = async (id: number) => {
    const r = await fetch('/api/admin/questions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, hidden: true }) });
    if (r.ok) setQa((l) => l.filter((x) => x.id !== id));
  };

  // 先依日期分段(新的在上),每一天裡再依股票分組:有問題的股票各一個可以點開的區塊,本檔排在最前面
  const days = [...qa.reduce((m, q) => m.set(q.day, [...(m.get(q.day) ?? []), q]), new Map<string, Qa[]>()).entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([day, items]) => ({
      day,
      groups: [...items.reduce((m, q) => m.set(q.code, { code: q.code, name: q.name, items: [...(m.get(q.code)?.items ?? []), q] }), new Map<string, { code: string; name: string; items: Qa[] }>()).values()].sort((a, b) => Number(b.code === code) - Number(a.code === code)),
    }));
  const WD = ['日', '一', '二', '三', '四', '五', '六'];
  const left = usage ? Math.max(0, usage.limit - usage.used) : null;
  return (
    <div className="space-y-4">
      <section className="card space-y-4 p-5 sm:p-6">
        <div className="min-w-0">
          <h2 className="text-xl font-bold">AI 分析:{name} 相對大盤</h2>
          <p className="mt-1.5 text-[15px] leading-7 text-ink-soft">
            說明今天大盤對這檔的影響、這檔相對大盤是強還是弱,依序從技術面、籌碼面看到估值與股本結構。數字由程式算好,AI 只負責整理與解讀,不給買賣建議。
          </p>
        </div>
        <div className="space-y-2">
          <label htmlFor="ai-q" className="block text-[15px] font-medium">想問什麼?<span className="ml-1 text-[13px] font-normal text-ink-faint">(選填,留空就是一般分析)</span></label>
          <textarea
            id="ai-q"
            value={question}
            onChange={(e) => setQuestion(e.target.value.slice(0, 200))}
            rows={3}
            disabled={busy}
            placeholder="例如:我聽說這家公司明年有新合約,請對照資料看看目前的籌碼與估值是否支持這個說法。"
            className="w-full rounded-md border border-line px-3 py-2 text-[15px] leading-7"
          />
          {question.trim() && (
            <div className="space-y-1">
              <label htmlFor="ai-src" className="block text-[15px] font-medium">你的資訊來源<span className="ml-1 text-[13px] font-normal text-ink-faint">(選填,建議填寫)</span></label>
              <input
                id="ai-src"
                value={source}
                onChange={(e) => setSource(e.target.value.slice(0, 100))}
                disabled={busy}
                placeholder="例如:經濟日報 10/20 報導、公司法說會、公司公告、個人判斷"
                className="w-full rounded-md border border-line px-3 py-2 text-[15px]"
              />
            </div>
          )}
          <p className="text-[13px] leading-5 text-ink-faint">
            你提供的消息或看法,AI 會連同你標示的來源一起引用,並對照資料說明支持、不支持或無法判斷,不會預測價格。問題最多 200 字({question.length}/200),問過的問題與來源會匿名收進下方「大家問過的問題」,只保留一週。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button onClick={() => run(false)} disabled={busy || !chart} className="rounded-md bg-brand px-5 py-2 text-[15px] font-medium text-white disabled:opacity-50">
            {busy ? '分析中…' : question.trim() ? '送出問題' : result ? '重新讀取' : '產生一般分析'}
          </button>
          {result && !busy && (
            <button onClick={() => run(true)} className="rounded-md border border-line bg-white px-3 py-2 text-sm text-ink-soft hover:bg-paper" title="忽略今天的快取、重新請 AI 分析(會用掉一次額度)">
              強制重寫
            </button>
          )}
          {usage?.unlimited && <span className="text-[13px] text-ink-faint">管理員不限次數</span>}
          {usage && !usage.unlimited && <span className="text-[13px] text-ink-faint">今天還有 <span className="num font-medium text-ink">{left}</span> / {usage.limit} 次(新產生才算;讀今天已有的結果不扣次數)</span>}
        </div>
      </section>

      {error && <p className="rounded-md bg-amber-50 px-3 py-2 text-sm leading-6 text-amber-800">{error}</p>}

      {busy && (
        <div className="space-y-1 text-sm text-ink-faint">
          <p>{wait?.status === 'running' ? 'AI 正在整理(約 1 分鐘)…' : wait ? '已排隊,等待處理…' : '正在整理這檔與大盤的資料…'}</p>
          {wait && wait.runner === false && <p className="text-amber-700">分析程式目前沒有在執行(管理員的電腦要開著並執行分析程式)。</p>}
        </div>
      )}

      {result && (
        <>
          <section className="card p-5 sm:p-6">
            {asked && <p className="mb-3 rounded-md bg-paper px-3 py-2 text-[15px] leading-7">你的問題:{asked}</p>}
            <Rich text={result.content} />
          </section>
          <p className="text-[13px] leading-5 text-ink-faint">
            {result.cached ? '本頁內容來自今天的快取。' : ''}本內容由 AI 依程式算出的數據與公開新聞標題整理,只供學習,不構成投資建議;AI 可能出錯或遺漏,請回頭對照各分頁的數據。「相對大盤」的計算只描述過去的關係,不預測未來。
            資料來源:日 K、法人、融資融券、當沖、借券、注意與處置股票、除權息預告為證交所與櫃買中心公開資料;大戶散戶為集保結算所股權分散表;台指期為臺灣期貨交易所;月營收、重大訊息為公開資訊觀測站;美股指數與匯率來自 Yahoo Finance(非官方,僅供參考);新聞標題來自經濟日報與工商時報。
          </p>
        </>
      )}

      <section className="card space-y-3 p-5 sm:p-6">
        <h2 className="text-xl font-bold">大家問過的問題</h2>
        {qa.length === 0 ? (
          <p className="text-[15px] leading-7 text-ink-soft">還沒有人問過問題。一般分析(不輸入問題)同一天只會產生一次,所有人共用。</p>
        ) : (
          <div className="space-y-5">
            {days.map((d) => (
              <div key={d.day} className="space-y-2">
                <h3 className="border-b border-line pb-1 text-base font-bold text-ink">
                  {fmtYmd(d.day)}(週{WD[new Date(`${d.day}T00:00:00Z`).getUTCDay()]})
                  <span className="ml-2 text-[13px] font-normal text-ink-faint">{d.groups.reduce((n, g) => n + g.items.length, 0)} 則</span>
                </h3>
                <ul className="space-y-2">
                  {d.groups.map((g) => (
                    <li key={g.code} className="rounded-md border border-line/70">
                      <details open={g.code === code} className="group">
                        <summary className="flex cursor-pointer flex-wrap items-center gap-2 px-4 py-3 text-[15px] leading-7">
                          <span className="rounded bg-blue-50 px-2 py-0.5 text-[14px] font-bold text-brand">{g.name}({g.code})</span>
                          <span className="text-[13px] text-ink-faint">{g.items.length} 則問題</span>
                        </summary>
                        <ul className="divide-y divide-line/60 border-t border-line/60">
                          {g.items.map((q) => (
                            <li key={q.id}>
                              <details className="px-4 py-3">
                                <summary className="cursor-pointer list-none text-[15px] leading-7">
                                  <span className="font-medium">{q.question}</span>
                                  <span className="mt-0.5 block text-[13px] text-ink-faint">資訊來源:{q.source || '未標示'}</span>
                                </summary>
                                <div className="mt-3 border-t border-line/60 pt-3">
                                  <Rich text={q.answer} />
                                  {isAdmin && (
                                    <button onClick={() => hide(q.id)} className="mt-3 text-[13px] text-up hover:underline">
                                      隱藏這則(管理員)
                                    </button>
                                  )}
                                </div>
                              </details>
                            </li>
                          ))}
                        </ul>
                      </details>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
        <p className="text-[13px] leading-5 text-ink-faint">只保留最近一週,依日期分段。問題是匿名的,不會顯示是誰問的;「資訊來源」是提問的人自己標示的;回答是 AI 依當天的資料整理,可能已經不是最新,僅供學習。</p>
      </section>
    </div>
  );
}
