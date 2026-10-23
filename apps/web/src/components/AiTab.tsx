'use client';

import { useCallback, useEffect, useState } from 'react';
import { buildRelativeSection, buildStockBrief, type Signal } from '@zys/shared';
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
  question: string;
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
  const [idx, basic, hold, dt, sbl, flows, margin] = await Promise.all([
    supabase.from('index_daily').select('date, close').order('date', { ascending: false }).limit(130),
    supabase.from('company_basic').select('capital, issued_shares').eq('stock_id', code).maybeSingle(),
    supabase.from('holders_weekly').select('data_date, big1000, big400, holders').eq('code', code).order('data_date', { ascending: false }).limit(8),
    supabase.from('daytrade_daily').select('date, shares').eq('code', code).order('date', { ascending: false }).limit(25),
    supabase.from('sbl_daily').select('date, balance').eq('code', code).order('date', { ascending: false }).limit(5),
    supabase.from('market_flows').select('date, net').eq('investor', 'foreign').order('date', { ascending: false }).limit(20),
    supabase.from('market_margin').select('date, margin_amount_k').order('date', { ascending: false }).limit(260),
  ]);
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
  return {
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
  const [usage, setUsage] = useState<{ used: number; limit: number } | null>(null);
  const [qa, setQa] = useState<Qa[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [asked, setAsked] = useState<string>('');

  const loadList = useCallback(async () => {
    const r = await fetch(`/api/ai-analysis?code=${encodeURIComponent(code)}`);
    if (!r.ok) return;
    const j = (await r.json()) as { used: number; limit: number; questions: Qa[] };
    setUsage({ used: j.used, limit: j.limit });
    setQa(j.questions);
  }, [code]);

  useEffect(() => {
    void loadList();
    void (async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return;
      const { data } = await supabase.from('profiles').select('role').eq('id', auth.user.id).maybeSingle();
      setIsAdmin(data?.role === 'admin');
    })();
  }, [loadList]);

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
          key: `rel:${last.date}:${code}`,
          brief: [rel, stockBrief].join('\n\n'),
          keywords: [name, code, ...(industry ? [industry] : [])],
          codes: [code],
          question: q || undefined,
          force,
        },
        (status, runner) => setWait({ status, runner }),
        (used, limit) => setUsage({ used, limit }),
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

  const left = usage ? Math.max(0, usage.limit - usage.used) : null;
  return (
    <div className="space-y-4">
      <section className="card space-y-4 p-5 sm:p-6">
        <div className="min-w-0">
          <h2 className="text-xl font-bold">AI 分析:{name} 相對大盤</h2>
          <p className="mt-1.5 text-[15px] leading-7 text-ink-soft">
            說明今天大盤對這檔的影響、這檔相對大盤是強還是弱,依序從技術面、籌碼面看到估值與股本結構。數字由程式算好,AI 只負責整理與解讀;不給買賣建議,新聞只當背景資訊,不用來解釋漲跌。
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
          <p className="text-[13px] leading-5 text-ink-faint">
            你提供的消息或看法會被當成「未經查證的前提」,AI 只會對照資料說明支持、不支持或無法判斷,不會預測價格。問題最多 200 字({question.length}/200),問過的問題會匿名收進下方「大家問過的問題」。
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
          {usage && <span className="text-[13px] text-ink-faint">今天還有 <span className="num font-medium text-ink">{left}</span> / {usage.limit} 次(新產生才算;讀今天已有的結果不扣次數)</span>}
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
          </p>
        </>
      )}

      <section className="card space-y-3 p-5 sm:p-6">
        <h2 className="text-xl font-bold">大家問過的問題</h2>
        {qa.length === 0 ? (
          <p className="text-[15px] leading-7 text-ink-soft">這檔還沒有人問過問題。一般分析(不輸入問題)同一天只會產生一次,所有人共用。</p>
        ) : (
          <ul className="divide-y divide-line/60 rounded-md border border-line/70">
            {qa.map((q) => (
              <li key={q.id}>
                <details className="group px-4 py-3">
                  <summary className="cursor-pointer list-none text-[15px] leading-7">
                    <span className="font-medium">{q.question}</span>
                    <span className="ml-2 text-[13px] text-ink-faint">{fmtYmd(q.day)}</span>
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
        )}
        <p className="text-[13px] leading-5 text-ink-faint">問題是匿名的,不會顯示是誰問的;回答是 AI 依當天的資料整理,可能已經不是最新,僅供學習。</p>
      </section>
    </div>
  );
}
