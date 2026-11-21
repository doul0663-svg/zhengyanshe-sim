'use client';

import { useEffect, useState } from 'react';
import { MemberList } from '@/components/MemberList';
import { RunnerStatus } from '@/components/RunnerStatus';
import { fmtDateTime } from '@/lib/format';
import { supabase } from '@/lib/supabase/client';

/** GitHub 觸發金鑰(cron-job.org 用它定時觸發收盤後工作)的到期日。換新金鑰時請同步更新這個日期；金鑰沒有到期日（2026 11/21 起使用的 zys-cron-dispatch）就設為 null。 */
const GITHUB_TOKEN_EXPIRES: string | null = null;

interface Fresh {
  label: string;
  value: string | null;
  /** 距今幾天(以台北時間的日期差計);null 代表沒資料 */
  ageDays: number | null;
  note: string;
}

interface JobRow {
  job: string;
  status: string;
  message: string | null;
  started_at: string;
}

const JOB_LABEL: Record<string, string> = {
  quote_poll: '盤中報價與撮合',
  daily_bars: '日 K 與指標更新',
  chips_institutional: '三大法人',
  chips_margin: '融資融券',
  valuation_daily: '本益比等估值',
  monthly_fundamentals: '月營收與 EPS（每月）',
  company_basic: '公司基本資料（每週）',
  new_listings: '新上市上櫃自動加入（每晚）',
  market_heatmap: '市場熱力圖',
  earnings_calendar: '財報與營收行事曆',
  treasury_daily: '美國公債殖利率',
  commodities_daily: '原油與商品價格',
  index_daily: '加權指數與台指',
  extended_compute: '擴充層每晚計算',
  clear_live: '清除過期即時報價',
  holders_history: '集保歷史補資料',
  tdcc_holders: '集保股權分散（每週）',
  us_index_daily: '美股指數',
  market_margin: '整體融資融券餘額',
  daytrade_sbl: '當沖與借券',
  futures_daily: '台指期與選擇權',
  macro_actuals: '總體經濟實際值',
  dividends: '股利與除權息',
};

const taipeiToday = () => new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);
const daysBetween = (isoDate: string) => Math.round((Date.parse(taipeiToday()) - Date.parse(isoDate.slice(0, 10))) / 86_400_000);

/** 市場資料的新鮮度:週末會自然落後 2–3 天,所以 3 天內算正常 */
const tone = (age: number | null, ok = 3, warn = 5) => (age === null ? 'text-up' : age <= ok ? 'text-down' : age <= warn ? 'text-warn' : 'text-up');
const dot = (age: number | null, ok = 3, warn = 5) => (age === null ? '🔴' : age <= ok ? '🟢' : age <= warn ? '🟡' : '🔴');

/** 資料庫已用量(免費額度 500 MB):超過 85% 轉黃、95% 轉紅 */
function DbUsage({ mb }: { mb: number }) {
  const pct = (mb / 500) * 100;
  const cls = pct >= 95 ? 'bg-up' : pct >= 85 ? 'bg-amber-500' : 'bg-down';
  return (
    <div className="space-y-2">
      <p className="text-body">
        已用 <b className="num">{mb.toLocaleString('zh-TW')}</b> MB／500 MB（<span className="num">{pct.toFixed(0)}</span>%）
        {pct >= 85 && <span className="chip-warn ml-2">接近免費額度，請考慮縮短保留期限或升級方案</span>}
      </p>
      <div className="h-2 overflow-hidden rounded-full bg-sunken" role="img" aria-label={`資料庫已用 ${pct.toFixed(0)}%`}>
        <div className={`h-full ${cls}`} style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
      <p className="text-caption text-ink-mute">免費額度 500 MB；每晚收錄新上市公司與每天的新資料都會慢慢增加用量。</p>
    </div>
  );
}

/** 管理員專用:系統狀態。確認自動更新有沒有在跑、資料有沒有停在舊的日期。 */
export default function StatusPage() {
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [fresh, setFresh] = useState<Fresh[]>([]);
  const [jobs, setJobs] = useState<JobRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  // 資料庫已用 MB;'na' 代表 SQL 31 還沒執行
  const [dbMb, setDbMb] = useState<number | 'na' | null>(null);

  useEffect(() => {
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      const { data: me } = auth.user ? await supabase.from('profiles').select('role').eq('id', auth.user.id).maybeSingle() : { data: null };
      const admin = me?.role === 'admin';
      setIsAdmin(admin);
      if (!admin) return;
      supabase.rpc('db_size_mb').then(({ data, error: e }) => setDbMb(e || data === null ? 'na' : Number(data)));

      const latest = async (table: string, col: string, code?: string) => {
        let q = supabase.from(table).select(col).order(col, { ascending: false }).limit(1);
        if (code) q = q.eq('code', code);
        const { data } = await q;
        return ((data as unknown as Record<string, string>[] | null)?.[0]?.[col] as string | undefined) ?? null;
      };
      const [bars, chips, val, sig, rev, quote, lastQuote, stats, jobRows] = await Promise.all([
        latest('daily_bars', 'date', '2330'),
        latest('chips_daily', 'date', '2330'),
        latest('valuation_daily', 'date', '2330'),
        latest('signals_daily', 'date', '2330'),
        latest('monthly_revenue', 'year_month', '2330'),
        supabase.from('quotes_live').select('updated_at').order('updated_at', { ascending: false }).limit(1),
        supabase.from('job_runs').select('message').eq('job', 'last_quote').order('started_at', { ascending: false }).limit(1),
        latest('pattern_stats', 'computed_at'),
        supabase.from('job_runs').select('job, status, message, started_at').order('started_at', { ascending: false }).limit(200),
      ]);
      if (jobRows.error) setError(jobRows.error.message);
      setJobs((jobRows.data as JobRow[] | null) ?? []);

      const quoteAt = (quote.data?.[0]?.updated_at as string | undefined) ?? ((lastQuote.data?.[0] as { message?: string } | undefined)?.message || undefined);
      const revAge = rev ? (() => { const [y, m] = rev.split('-').map(Number) as [number, number]; const n = new Date(Date.now() + 8 * 3600_000); return (n.getUTCFullYear() - y) * 12 + (n.getUTCMonth() + 1 - m); })() : null;
      setFresh([
        { label: '日 K 與技術指標', value: bars, ageDays: bars ? daysBetween(bars) : null, note: '收盤後 14:30 起自動更新' },
        { label: '三大法人與融資融券', value: chips, ageDays: chips ? daysBetween(chips) : null, note: '法人約 16:00 後、融資券約 21:30 後公布' },
        { label: '本益比等估值', value: val, ageDays: val ? daysBetween(val) : null, note: '約 17:30 後公布' },
        { label: '每日訊號', value: sig, ageDays: sig ? daysBetween(sig) : null, note: '隨以上資料更新後重算' },
        { label: '月營收（最新月份）', value: rev, ageDays: revAge === null ? null : revAge * 30, note: '每月 10 日前後公布，落後 1–2 個月屬正常' },
        { label: '歷史統計', value: stats ? stats.slice(0, 10) : null, ageDays: stats ? daysBetween(stats) : null, note: '日 K 更新後重算' },
        { label: '最後一次即時報價', value: quoteAt ? fmtDateTime(quoteAt) : null, ageDays: quoteAt ? daysBetween(quoteAt) : null, note: '只有盤中有人在看或有委託時才會更新，週末與盤後停在上次是正常的' },
      ]);
    })();
  }, []);

  if (isAdmin === null) return <div className="sk-card" role="status" aria-label="載入中" />;
  if (!isAdmin) return <div className="card p-6 text-sm text-ink-soft">這一頁只有幹部可以看。</div>;

  // 每個工作最後一次成功與最後一次失敗
  const byJob = new Map<string, { ok?: JobRow; fail?: JobRow }>();
  for (const j of jobs) {
    const e = byJob.get(j.job) ?? {};
    if (j.status === 'success' && !e.ok) e.ok = j;
    if (j.status === 'failed' && !e.fail) e.fail = j;
    byJob.set(j.job, e);
  }
  const problems = fresh.filter((f) => f.label !== '最後一次即時報價' && f.label !== '月營收（最新月份）' && (f.ageDays === null || f.ageDays > 5));
  const failedRecent = [...byJob.entries()].filter(([, e]) => e.fail && (!e.ok || e.fail.started_at > e.ok.started_at));

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">系統狀態</h1>
      {(() => {
        if (!GITHUB_TOKEN_EXPIRES) return null;
        const left = Math.ceil((Date.parse(`${GITHUB_TOKEN_EXPIRES}T00:00:00+08:00`) - Date.now()) / 86_400_000);
        if (left > 14) return null;
        return (
          <p className="rounded-md bg-warn-soft px-3 py-2 text-sm text-warn">
            {left > 0 ? `GitHub 觸發金鑰將在 ${left} 天後（${GITHUB_TOKEN_EXPIRES}）到期。` : `GitHub 觸發金鑰已在 ${GITHUB_TOKEN_EXPIRES} 到期。`}到期後定時工作會失敗，請到 GitHub 重新產生金鑰、更新 .env 的 GITHUB_DISPATCH_TOKEN 與 cron-job.org 的各個工作。
          </p>
        );
      })()}

      <div className={`rounded-md px-4 py-3 text-sm ${problems.length === 0 && failedRecent.length === 0 ? 'bg-down-soft text-down' : 'bg-danger-soft text-up'}`}>
        {problems.length === 0 && failedRecent.length === 0
          ? '自動更新看起來正常：各項資料都在最近幾天內。'
          : `有 ${problems.length + failedRecent.length} 項需要留意：${[...problems.map((p) => p.label), ...failedRecent.map(([j]) => JOB_LABEL[j] ?? j)].join('、')}。請確認 Worker 有在執行。`}
      </div>

      <RunnerStatus />

      <MemberList />

      <ProfileRequests />

      <section className="card p-5">
        <h2 className="mb-3 text-lg font-bold">資料新鮮度</h2>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-ink-mute">
              <th className="py-2 font-normal">項目</th>
              <th className="font-normal">最新資料</th>
              <th className="font-normal">距今</th>
              <th className="hidden font-normal md:table-cell">說明</th>
            </tr>
          </thead>
          <tbody>
            {fresh.map((f) => {
              const monthly = f.label.startsWith('月營收');
              const isQuote = f.label === '最後一次即時報價';
              // 即時報價只有開著手機報價程式才會有;盤後收盤資料正常更新時,即時報價停著是正常的,不當作異常
              const closeOk = (fresh.find((x) => x.label === '日 K 與技術指標')?.ageDays ?? 99) <= 5;
              const quoteIdle = isQuote && closeOk;
              const ok = monthly ? 62 : quoteIdle ? 99999 : 3;
              const warn = monthly ? 95 : quoteIdle ? 99999 : 5;
              return (
                <tr key={f.label} className="border-b border-line/60 align-top">
                  <td className="py-2">{quoteIdle ? '⚪' : dot(f.ageDays, ok, warn)} {f.label}</td>
                  <td className="num">{f.value ?? '—'}</td>
                  <td className={`num ${quoteIdle ? 'text-ink-mute' : tone(f.ageDays, ok, warn)}`}>{f.ageDays === null ? (quoteIdle ? '未開啟' : '沒有資料') : monthly ? `${Math.round(f.ageDays / 30)} 個月` : f.ageDays === 0 ? '今天' : `${f.ageDays} 天`}</td>
                  <td className="hidden text-xs text-ink-mute md:table-cell">{quoteIdle ? '沒有開手機報價程式時不會有即時報價；盤後的收盤資料已正常更新，所以這是正常的' : f.note}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-ink-mute">🟢 正常（週末資料會自然落後 2–3 天）· 🟡 偏舊 · 🔴 停了或沒有資料</p>
      </section>

      <section className="card p-5">
        <h2 className="mb-3 text-lg font-bold">資料庫用量</h2>
        {dbMb === null ? (
          <div className="sk-line w-1/2" />
        ) : dbMb === 'na' ? (
          <p className="text-sm text-ink-soft">還讀不到用量（需要先執行 SQL 31）。也可以到 Supabase 後台的 Settings → Usage 查看。</p>
        ) : (
          <DbUsage mb={dbMb} />
        )}
      </section>

      <section className="card p-5">
        <h2 className="mb-3 text-lg font-bold">Worker 工作紀錄</h2>
        {error && <p className="mb-2 text-sm text-up">{error}</p>}
        {byJob.size === 0 ? (
          <p className="text-sm text-ink-soft">還沒有任何執行紀錄。Worker 在盤後完成更新時才會寫入；如果一直是空的，代表 Worker 沒有在跑。</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-ink-mute">
                <th className="py-2 font-normal">工作</th>
                <th className="font-normal">最後一次成功</th>
                <th className="font-normal">最近的失敗</th>
              </tr>
            </thead>
            <tbody>
              {[...byJob.entries()].map(([job, e]) => (
                <tr key={job} className="border-b border-line/60 align-top">
                  <td className="py-2">{JOB_LABEL[job] ?? job}</td>
                  <td className="num">{e.ok ? <>{fmtDateTime(e.ok.started_at)}<span className="ml-2 text-xs text-ink-mute">{e.ok.message}</span></> : '—'}</td>
                  {/* 失敗之後又成功過的,算「已恢復」,用灰字;還沒恢復的才用紅字 */}
                  <td className={e.fail ? (e.ok && e.ok.started_at > e.fail.started_at ? 'text-ink-mute' : 'text-up') : 'text-ink-mute'}>
                    {e.fail ? (
                      <>
                        {e.ok && e.ok.started_at > e.fail.started_at && <span className="chip-neutral mr-2">已恢復</span>}
                        <span className="num">{fmtDateTime(e.fail.started_at)}</span> {e.fail.message}
                      </>
                    ) : (
                      '無'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

/** 使用者在個股頁按「申請建立」的公司簡介,依申請次數排序(每週處理的名單) */
function ProfileRequests() {
  const [rows, setRows] = useState<{ stock_id: string; request_count: number; last_requested_at: string; short_name: string }[] | null>(null);
  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('profile_requests').select('stock_id, request_count, last_requested_at').eq('status', 'pending').order('request_count', { ascending: false }).order('first_requested_at').limit(30);
      const ids = (data ?? []).map((r) => r.stock_id as string);
      const { data: names } = ids.length ? await supabase.from('company_basic').select('stock_id, short_name').in('stock_id', ids) : { data: [] };
      const nm = new Map((names ?? []).map((n) => [n.stock_id as string, n.short_name as string]));
      setRows((data ?? []).map((r) => ({ stock_id: r.stock_id as string, request_count: Number(r.request_count), last_requested_at: r.last_requested_at as string, short_name: nm.get(r.stock_id as string) ?? '' })));
    })();
  }, []);
  if (!rows || rows.length === 0) return null;
  return (
    <section className="card p-5">
      <h2 className="mb-1 text-lg font-bold">待處理的公司簡介申請</h2>
      <p className="mb-3 text-xs text-ink-mute">依申請次數排序。處理完在 SQL 編輯器執行 import_company_profile 匯入，該筆會自動標為完成。</p>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs text-ink-mute">
            <th className="py-2 font-normal">公司</th>
            <th className="text-right font-normal">申請次數</th>
            <th className="pl-4 font-normal">最近申請</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.stock_id} className="border-b border-line/60">
              <td className="py-2"><span className="num mr-1.5 text-ink-soft">{r.stock_id}</span>{r.short_name}</td>
              <td className="num text-right">{r.request_count}</td>
              <td className="num pl-4 text-ink-soft">{fmtDateTime(r.last_requested_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
