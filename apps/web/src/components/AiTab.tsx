'use client';

import { useEffect, useState } from 'react';
import { REL_SYSTEM_PROMPT, US_INDICES, buildGlobalSection, buildRelativeSection, buildStockBrief, type Signal } from '@zys/shared';
import { fmtYmd } from '@/lib/format';
import { supabase } from '@/lib/supabase/client';
import type { ChartData } from '@/lib/useChartData';
import type { ChipData } from '@/lib/useChipData';
import type { FundamentalData } from '@/lib/useFundamentalData';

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
  if (idxBars.length === 0) throw new Error('沒有加權指數資料，無法比較大盤');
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

interface NewsLink {
  title: string;
  link: string;
}

/**
 * AI 分析分頁:把這一檔最新的資料、分析規則、新聞標題與使用者的問題,整理成一段提示詞複製起來,
 * 讓使用者貼到自己的 Claude、ChatGPT 或 Gemini。所有數字都由程式算好,網站本身不呼叫 AI。
 */
export function AiTab({ code, name, industry, chart, chips, fund }: { code: string; name: string; industry: string | null; chart: ChartData | null; chips: ChipData | null; fund: FundamentalData | null }) {
  const [error, setError] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [source, setSource] = useState('');
  // 近期消息的連結:提示詞裡只放標題與出處,連結由畫面依標題補上
  const [newsLinks, setNewsLinks] = useState<NewsLink[]>([]);
  useEffect(() => {
    let alive = true;
    void fetch(`/api/stock-news?code=${encodeURIComponent(code)}&name=${encodeURIComponent(name)}`)
      .then((r) => (r.ok ? (r.json() as Promise<{ media: NewsLink[]; reports: NewsLink[] }>) : null))
      .then((j) => alive && j && setNewsLinks([...j.reports, ...j.media]))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [code, name]);

  /** 把這檔最新的資料整理成簡報文字 */
  const prepare = async (chart: ChartData) => {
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
    return { last, brief: [rel, ex.globalText, stockBrief].filter(Boolean).join('\n\n') };
  };

  // 把規則、最新資料、新聞標題與使用者的需求組成一段提示詞,複製後貼到自己的 Claude、ChatGPT 或 Gemini
  const [copied, setCopied] = useState<'overview' | 'question' | null>(null);
  const [copying, setCopying] = useState(false);
  const copyPrompt = async (mode: 'overview' | 'question') => {
    if (!chart || chart.bars.length < 30) {
      setError('這檔的日 K 資料不足 30 個交易日，無法整理。');
      return;
    }
    setError(null);
    setCopying(true);
    try {
      const { brief } = await prepare(chart);
      const q = question.trim();
      const src = source.trim();
      let titles = newsLinks;
      if (titles.length === 0) {
        // 新聞還沒載入完就點了複製:當場抓一次(最多等 12 秒,抓不到就不放新聞)
        try {
          const r = await fetch(`/api/stock-news?code=${encodeURIComponent(code)}&name=${encodeURIComponent(name)}`, { signal: AbortSignal.timeout(12_000) });
          if (r.ok) {
            const j = (await r.json()) as { media: NewsLink[]; reports: NewsLink[] };
            titles = [...j.reports, ...j.media];
          }
        } catch {
          /* 沒有新聞就只放資料 */
        }
      }
      const news = titles.slice(0, 10).map((n) => `- ${n.title}`).join('\n');
      const task = mode === 'question' && q
        ? `【我的疑問】\n${q}\n${src ? `【我的資訊來源】${src}\n` : ''}請對照上面的資料回答：資料支持、不支持或無法判斷，並說明理由；不要預測價格。`
        : '請對這檔做整體統整，並給出你自己的看法。';
      const text = [
        `以下是你要遵守的角色與規則：\n${REL_SYSTEM_PROMPT}`,
        `【這檔的資料（由網站程式算好）】\n${brief}`,
        news ? `【近期新聞標題（只有標題）】\n${news}` : '',
        `【我的需求】\n${task}`,
        '回答之後我可能會繼續追問，請沿用同樣的規則。',
      ].filter(Boolean).join('\n\n');
      await navigator.clipboard.writeText(text);
      setCopied(mode);
      setTimeout(() => setCopied(null), 4000);
    } catch (e) {
      setError(e instanceof Error && e.name === 'NotAllowedError' ? '瀏覽器不允許自動複製，請改用電腦版 Chrome 或 Safari，或檢查瀏覽器的剪貼簿權限。' : '整理提示詞失敗，請稍後再試。');
    } finally {
      setCopying(false);
    }
  };

  return (
    <div className="space-y-4">
      <section className="card space-y-5 p-5 sm:p-6">
        <div className="min-w-0">
          <h2 className="text-h2">AI 分析：{name} 相對大盤</h2>
          <p className="mt-1.5 text-body leading-7 text-ink-soft">整理這檔相對大盤是強還是弱。數字由程式算好，AI 只負責解讀，不給買賣建議。</p>
        </div>

        <div className="lg:grid lg:grid-cols-5 lg:gap-8">
        <ol className="space-y-5 lg:col-span-3">
          <li className="space-y-2">
            <label htmlFor="ai-q" className="block text-body font-medium">
              <span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-brand text-body-sm text-white">1</span>
              想問什麼？<span className="ml-1 text-body-sm font-normal text-ink-mute">（選填，留空就是整體統整）</span>
            </label>
            <textarea
              id="ai-q"
              value={question}
              onChange={(e) => setQuestion(e.target.value.slice(0, 200))}
              rows={3}
              placeholder="例如：最近外資連續賣超，這是短期現象，還是趨勢轉變？請對照資料說明。"
              className="w-full rounded-md border border-line bg-surface px-3 py-2 text-body leading-7 text-ink placeholder:text-ink-mute"
            />
            {question.trim() && (
              <div className="space-y-1">
                <label htmlFor="ai-src" className="block text-body font-medium">你的資訊來源<span className="ml-1 text-body-sm font-normal text-ink-mute">（選填，建議填寫）</span></label>
                <input
                  id="ai-src"
                  value={source}
                  onChange={(e) => setSource(e.target.value.slice(0, 100))}
                  placeholder="例如：經濟日報 10/20 報導、公司法說會、公司公告、個人判斷"
                  className="w-full rounded-md border border-line bg-surface px-3 py-2 text-body text-ink placeholder:text-ink-mute"
                />
              </div>
            )}
            <p className="text-body-sm text-ink-mute">{question.length}／200 字。你的問題只會留在你自己的 AI 裡，不會存進站內。</p>
          </li>

          <li className="space-y-2">
            <p className="text-body font-medium">
              <span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-brand text-body-sm text-white">2</span>
              複製提示詞
            </p>
            <button onClick={() => copyPrompt(question.trim() ? 'question' : 'overview')} disabled={copying || !chart} className="btn-primary w-full sm:w-auto">
              {copying ? '整理中…' : copied ? '已複製 ✓　請到你的 AI 貼上' : question.trim() ? '複製「我的疑問」提示詞' : '複製「整體統整」提示詞'}
            </button>
            <p role="status" className="sr-only">{copied ? '已複製，請到你的 AI 貼上。' : ''}</p>
          </li>

          <li className="space-y-2">
            <p className="text-body font-medium">
              <span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-brand text-body-sm text-white">3</span>
              打開你的 AI，貼上
            </p>
            <div className="flex flex-wrap gap-2">
              <a href="https://claude.ai/new" target="_blank" rel="noopener noreferrer" className="btn-secondary">Claude</a>
              <a href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer" className="btn-secondary">ChatGPT</a>
              <a href="https://gemini.google.com/app" target="_blank" rel="noopener noreferrer" className="btn-secondary">Gemini</a>
            </div>
          </li>
        </ol>

        {/* 平板橫放與電腦：右欄說明 AI 會看到哪些資料，避免右邊整片空白 */}
        <aside className="hidden rounded-md border border-line bg-paper/60 p-4 lg:col-span-2 lg:block">
          <h3 className="text-body font-bold">提示詞裡會放哪些資料</h3>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-body-sm leading-6 text-ink-soft">
            <li>日 K、技術指標與相對大盤強弱{chart?.statusDate ? `（資料日 ${fmtYmd(chart.statusDate)}）` : ''}</li>
            <li>三大法人、融資融券、當沖與借券</li>
            <li>集保大戶與散戶持股</li>
            <li>月營收與重大訊息</li>
            <li>台指期、美股指數與匯率</li>
            <li>注意、處置股票與除權息預告</li>
            <li>近期新聞標題</li>
          </ul>
          <p className="mt-3 text-body-sm leading-6 text-ink-mute">
            按下複製後，網站會把這些資料、分析規則和你的問題整理成一段提示詞。貼到你自己的 AI 就能得到統整或解答，之後還可以接著追問；AI 會對照資料說明支持、不支持或無法判斷，不會預測價格。
          </p>
        </aside>
        </div>

        <details className="text-body-sm text-ink-mute lg:hidden">
          <summary className="cursor-pointer select-none">這是怎麼運作的？</summary>
          <p className="mt-2 leading-6">
            按下複製後，網站會把這檔最新的資料、分析規則和你的問題整理成一段提示詞放進剪貼簿。貼到你自己的 AI 就能得到統整或疑問的解答，之後還可以接著追問。你提供的消息或看法，AI 會連同你標示的來源一起引用，並對照資料說明支持、不支持或無法判斷，不會預測價格。
          </p>
        </details>
      </section>

      {error && <p className="rounded-md bg-warn-soft px-3 py-2 text-sm leading-6 text-warn">{error}</p>}
    </div>
  );
}
