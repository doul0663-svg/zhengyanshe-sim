import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  MACRO_KINDS,
  blsSeriesMap,
  etToUtcIso,
  fomcStatementUrl,
  macroEventKey,
  macroHistory,
  macroPrevious,
  macroValue,
  parseFedTargetRange,
  parseFuturesDaily,
  parseInstitutional,
  parseMacroEventKey,
  parsePcr,
  type BlsData,
  type MacroKind,
} from '@zys/shared';
import { db } from './db';
import { fetchJson, fetchText } from './http';
import { fetchDatedTaifex } from './taifex-dated';

const TAIFEX = 'https://openapi.taifex.com.tw/v1';
const BLS_URL = 'https://api.bls.gov/publicAPI/v1/timeseries/data/';

const chunk = <T>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

async function upsert(table: string, rows: object[], onConflict: string): Promise<number> {
  let n = 0;
  for (const part of chunk(rows, 500)) {
    const { error } = await db.from(table).upsert(part, { onConflict });
    if (error) throw new Error(`${table} 寫入失敗: ${error.message}`);
    n += part.length;
  }
  return n;
}

/** 期交所的台指期日夜盤、Put/Call Ratio、三大法人期貨未平倉。來源每次只提供最新一個交易日(PCR 提供近期多日),靠每天累積。 */
export async function runFuturesUpdate(): Promise<{ bars: number; pcr: number; inst: number }> {
  // 兩個來源各抓一次,任一個成功就算數:openapi 的 JSON 常比下載介面晚一個交易日才更新(甚至整天停在前一天),
  // 下載介面比較早更新但偶爾拒絕查詢;重複寫入同一天用 upsert,不會出錯。
  const errors: string[] = [];
  let bars: Record<string, unknown>[] = [];
  let pcrRows: object[] = [];
  let instRows: object[] = [];

  try {
    const [fut, pcr, inst] = await Promise.all([
      fetchJson(`${TAIFEX}/DailyMarketReportFut`),
      fetchText(`${TAIFEX}/PutCallRatio`),
      fetchJson(`${TAIFEX}/MarketDataOfMajorInstitutionalTradersDetailsOfFuturesContractsBytheDate`),
    ]);
    bars = parseFuturesDaily(fut as Record<string, unknown>[]).map((b) => ({
      trade_date: b.date,
      contract: 'TX',
      session: b.session,
      open: b.open,
      high: b.high,
      low: b.low,
      close: b.close,
      settle: b.settle,
      volume: b.volume,
      open_interest: b.openInterest,
    }));
    const pcrParsed = parsePcr(pcr);
    if (!pcrParsed.length) throw new Error('期交所 Put/Call Ratio 回傳了資料但解析不出任何一列(格式可能改了)');
    pcrRows = pcrParsed.map((r) => ({
      trade_date: r.date,
      put_volume: r.putVolume,
      call_volume: r.callVolume,
      pcr_volume: r.pcrVolume,
      put_oi: r.putOi,
      call_oi: r.callOi,
      pcr_oi: r.pcrOi,
    }));
    instRows = parseInstitutional(inst as Record<string, unknown>[]).map((r) => ({
      trade_date: r.date,
      contract: r.contract,
      investor: r.investor,
      long_oi: r.longOi,
      short_oi: r.shortOi,
      net_oi: r.netOi,
    }));
  } catch (e) {
    errors.push(`openapi:${e instanceof Error ? e.message : e}`);
  }

  try {
    const d = await fetchDatedTaifex();
    bars = [...bars, ...(d.futRows as Record<string, unknown>[])];
    pcrRows = [...pcrRows, ...d.pcrRows];
    instRows = [...instRows, ...d.instRows];
  } catch (e) {
    errors.push(`下載介面:${e instanceof Error ? e.message : e}`);
  }

  // 同一個鍵出現兩次時,PostgreSQL 的 upsert 會報錯,先去重(後面的覆蓋前面的)
  const uniq = <T extends Record<string, unknown>>(rows: T[], keys: string[]) => [...new Map(rows.map((r) => [keys.map((k) => String(r[k])).join('|'), r])).values()];
  bars = uniq(bars, ['trade_date', 'contract', 'session']);
  pcrRows = uniq(pcrRows as Record<string, unknown>[], ['trade_date']);
  instRows = uniq(instRows as Record<string, unknown>[], ['trade_date', 'contract', 'investor']);
  if (!bars.length && !pcrRows.length && !instRows.length) throw new Error(`期交所沒有回傳可用的資料(${errors.join(';')})`);
  if (errors.length) console.error('[期貨] 部分來源失敗:', errors.join(';'));
  return {
    bars: await upsert('futures_daily', bars, 'trade_date,contract,session'),
    pcr: await upsert('options_pcr', pcrRows, 'trade_date'),
    inst: await upsert('futures_institutional', instRows, 'trade_date,contract,investor'),
  };
}

// ───────────── 美國總經事件 ─────────────

interface Schedule {
  nfp: { ref: string; date: string }[];
  cpi: { ref: string; date: string }[];
  fomc: { date: string; sep: boolean }[];
}

const titleOf = (kind: MacroKind, ref: string) => {
  const t = MACRO_KINDS[kind].title;
  return kind === 'fomc' ? t : `${t}(${Number(ref.slice(5))} 月數據)`;
};

const loadSchedule = (): Schedule => JSON.parse(readFileSync(join(process.cwd(), 'data', 'macro-schedule.json'), 'utf8'));

/** 日程裡只寫入公布時間在最近 45 天以內及未來的事件(更早的不補,避免把整年舊事件塞進畫面)。 */
const SEED_BACK_DAYS = 45;

/** 把發布日程寫進資料庫。只寫入日程欄位(標題、時間、單位…),不會動到已經抓到的前值與實際值。 */
export async function seedMacroEvents(now = new Date()): Promise<number> {
  const sched = loadSchedule();
  const cutoff = now.getTime() - SEED_BACK_DAYS * 86_400_000;
  const rows: { release_at: string; [k: string]: unknown }[] = [];
  const add = (kind: MacroKind, ref: string, date: string, time: string, extraTitle = '') => {
    const info = MACRO_KINDS[kind];
    rows.push({
      event_key: macroEventKey(kind, ref),
      title: titleOf(kind, ref) + extraTitle,
      country: 'US',
      release_at: etToUtcIso(date, time),
      importance: info.importance,
      unit: info.unit,
      source: kind === 'fomc' ? '聯準會公告' : 'BLS',
    });
  };
  for (const e of sched.nfp) {
    add('nfp', e.ref, e.date, '08:30');
    add('unrate', e.ref, e.date, '08:30');
  }
  for (const e of sched.cpi) {
    add('cpi_yoy', e.ref, e.date, '08:30');
    add('cpi_core', e.ref, e.date, '08:30');
  }
  for (const e of (sched as Schedule & { bea?: { key: string; title: string; date: string }[] }).bea ?? []) {
    rows.push({ event_key: e.key, title: e.title, country: 'US', release_at: etToUtcIso(e.date, '08:30'), importance: 3, unit: null, source: 'BEA(美國經濟分析局)' });
  }
  for (const e of sched.fomc) add('fomc', e.date, e.date, '14:00', e.sep ? '(含經濟預測)' : '');

  const wanted = rows.filter((r) => new Date(r.release_at).getTime() >= cutoff);
  let n = 0;
  for (const part of chunk(wanted, 200)) {
    const { error } = await db.from('macro_events').upsert(part, { onConflict: 'event_key,release_at' });
    if (error) throw new Error(`macro_events 寫入失敗: ${error.message}`);
    n += part.length;
  }
  return n;
}

const SERIES = { payroll: 'CES0000000001', unrate: 'LNS14000000', cpiCoreNsa: 'CUUR0000SA0L1E', cpiNsa: 'CUUR0000SA0' } as const;

async function fetchBls(startYear: number, endYear: number): Promise<BlsData> {
  const res = await fetch(BLS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ seriesid: Object.values(SERIES), startyear: String(startYear), endyear: String(endYear) }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`BLS HTTP ${res.status}`);
  const j = (await res.json()) as { status: string; message?: string[]; Results?: { series: { seriesID: string; data: { year: string; period: string; value: string }[] }[] } };
  if (j.status !== 'REQUEST_SUCCEEDED' || !j.Results) throw new Error(`BLS 回應異常: ${j.status} ${(j.message ?? []).join(' ')}`);
  const by = new Map(j.Results.series.map((s) => [s.seriesID, s]));
  return {
    payroll: blsSeriesMap(by.get(SERIES.payroll)),
    unrate: blsSeriesMap(by.get(SERIES.unrate)),
    cpiCoreNsa: blsSeriesMap(by.get(SERIES.cpiCoreNsa)),
    cpiNsa: blsSeriesMap(by.get(SERIES.cpiNsa)),
  };
}

interface EventRow {
  id: string;
  event_key: string;
  release_at: string;
  previous: number | null;
  actual: number | null;
}

/** 公布後多久重試一次:前 1 小時每 10 分鐘,之後每 2 小時(24 小時內)、每 12 小時(7 天內)、每天(60 天內,用來補登過去的事件)。BLS 免註冊 API 每天限 25 次,所以不能太密。 */
export function macroRetryDelayMs(ageMs: number): number | null {
  const H = 3_600_000;
  if (ageMs < 0) return null;
  if (ageMs < H) return 10 * 60_000;
  if (ageMs < 24 * H) return 2 * H;
  if (ageMs < 7 * 24 * H) return 12 * H;
  if (ageMs < 60 * 24 * H) return 24 * H;
  return null;
}

const lastMacroTry = new Map<string, number>();
let previousFilledOn = '';

/**
 * 補上 BLS 公布的實際值(公布時間已過、尚無實際值的事件),以及每天一次補「前值」。
 * 回傳更新的事件數;沒有需要處理的事件時不會呼叫 BLS。
 */
export async function runMacroActuals(now = new Date(), today = now.toISOString().slice(0, 10)): Promise<number> {
  const { data, error } = await db
    .from('macro_events')
    .select('id, event_key, release_at, previous, actual')
    .gte('release_at', new Date(now.getTime() - 60 * 86_400_000).toISOString())
    .lte('release_at', new Date(now.getTime() + 120 * 86_400_000).toISOString());
  if (error) throw new Error(`讀取總經事件失敗: ${error.message}`);
  const events = (data ?? []) as EventRow[];

  const due = events.filter((e) => {
    const k = parseMacroEventKey(e.event_key);
    if (!k || !MACRO_KINDS[k.kind].auto || e.actual !== null) return false;
    const age = now.getTime() - new Date(e.release_at).getTime();
    const delay = macroRetryDelayMs(age);
    if (delay === null) return false;
    // 公布後 2 分鐘才開始抓,避免 BLS 還沒更新
    if (age < 2 * 60_000) return false;
    return now.getTime() - (lastMacroTry.get(e.id) ?? 0) >= delay;
  });
  const needPrev = previousFilledOn !== today ? events.filter((e) => e.previous === null && parseMacroEventKey(e.event_key) && MACRO_KINDS[parseMacroEventKey(e.event_key)!.kind].auto) : [];
  const targets = [...new Map([...due, ...needPrev].map((e) => [e.id, e])).values()];
  if (!targets.length) return 0;

  const refs = targets.map((e) => parseMacroEventKey(e.event_key)!.ref);
  const years = refs.map((r) => Number(r.slice(0, 4)));
  const bls = await fetchBls(Math.min(...years) - 1, Math.max(...years));
  for (const e of due) lastMacroTry.set(e.id, now.getTime());
  if (needPrev.length) previousFilledOn = today;

  let updated = 0;
  for (const e of targets) {
    const { kind, ref } = parseMacroEventKey(e.event_key)!;
    const patch: Record<string, unknown> = {};
    const isDue = due.includes(e);
    if (isDue) {
      const actual = macroValue(kind, ref, bls);
      if (actual !== null) patch.actual = actual;
    }
    const prev = macroPrevious(kind, ref, bls);
    if (prev !== null && (e.previous === null || isDue)) patch.previous = prev;
    if (!Object.keys(patch).length) continue;
    patch.updated_at = new Date().toISOString();
    const { error: upErr } = await db.from('macro_events').update(patch).eq('id', e.id);
    if (upErr) throw new Error(`更新總經事件失敗: ${upErr.message}`);
    updated++;
  }
  return updated;
}

// ───────────── FOMC 利率決策(聯準會聲明稿) ─────────────

const fedRateCache = new Map<string, number>(); // 決策日 -> 目標區間上限
let fomcPrevFilledOn = '';

/** 抓某次會議聲明稿的目標區間上限;聲明稿還沒出現(404)或解析不出來回傳 null。 */
async function fedUpperRate(decisionDate: string): Promise<number | null> {
  const cached = fedRateCache.get(decisionDate);
  if (cached !== undefined) return cached;
  let html: string;
  try {
    html = await fetchText(fomcStatementUrl(decisionDate));
  } catch {
    return null;
  }
  const r = parseFedTargetRange(html);
  if (!r) return null;
  fedRateCache.set(decisionDate, r.upper);
  return r.upper;
}

/**
 * 補上 FOMC 利率決策的實際值(聲明稿的目標區間上限)與前值(前一次會議的上限)。
 * 聲明稿是官方公開網頁,格式解析失敗時不寫入、留待下次重試,不會猜測。回傳更新的事件數。
 */
export async function runFomcRates(now = new Date(), today = now.toISOString().slice(0, 10)): Promise<number> {
  const { data, error } = await db
    .from('macro_events')
    .select('id, event_key, release_at, previous, actual')
    .like('event_key', 'us_fomc:%')
    .gte('release_at', new Date(now.getTime() - 60 * 86_400_000).toISOString())
    .lte('release_at', new Date(now.getTime() + 120 * 86_400_000).toISOString());
  if (error) throw new Error(`讀取 FOMC 事件失敗: ${error.message}`);
  const events = (data ?? []) as EventRow[];
  const meetings = loadSchedule().fomc.map((m) => m.date).sort();

  const dailyPrev = fomcPrevFilledOn !== today;
  let touched = false;
  let updated = 0;
  for (const e of events) {
    const date = parseMacroEventKey(e.event_key)?.ref;
    if (!date) continue;
    const age = now.getTime() - new Date(e.release_at).getTime();
    const delay = macroRetryDelayMs(age);
    const needActual = e.actual === null && delay !== null && age >= 2 * 60_000 && now.getTime() - (lastMacroTry.get(e.id) ?? 0) >= delay;
    const needPrev = e.previous === null && dailyPrev;
    if (!needActual && !needPrev) continue;
    touched = true;
    if (needActual) lastMacroTry.set(e.id, now.getTime());

    const patch: Record<string, unknown> = {};
    if (needActual) {
      const upper = await fedUpperRate(date);
      if (upper !== null) patch.actual = upper;
    }
    if (e.previous === null) {
      const prevDate = [...meetings].reverse().find((d) => d < date);
      // 前一次會議必須已經開完(日期早於今天)才能取得聲明稿
      if (prevDate && prevDate < today) {
        const prev = await fedUpperRate(prevDate);
        if (prev !== null) patch.previous = prev;
      }
    }
    if (!Object.keys(patch).length) continue;
    patch.updated_at = new Date().toISOString();
    const { error: upErr } = await db.from('macro_events').update(patch).eq('id', e.id);
    if (upErr) throw new Error(`更新 FOMC 事件失敗: ${upErr.message}`);
    updated++;
  }
  if (touched && dailyPrev) fomcPrevFilledOn = today;
  return updated;
}

// ───────────── 歷史序列(走勢圖用) ─────────────

let seriesFilledOn = '';

/**
 * 每天一次(或手動)更新總體經濟走勢圖的歷史序列:BLS 的非農/失業率/CPI(最近 36 個月)與 FOMC 各次會議的利率上限。
 * 需要資料表 macro_series。BLS 免註冊 API 每天限 25 次,這裡一天只呼叫 1 次。回傳寫入筆數。
 */
export async function runMacroSeries(today = new Date().toISOString().slice(0, 10), force = false): Promise<number> {
  if (!force && seriesFilledOn === today) return 0;
  const year = Number(today.slice(0, 4));
  const bls = await fetchBls(year - 4, year);
  const hist = macroHistory(bls, 36);
  const rows: { series_key: string; ref: string; value: number; updated_at: string }[] = [];
  const stamp = new Date().toISOString();
  for (const [key, pts] of Object.entries(hist)) for (const p of pts) rows.push({ series_key: key, ref: p.ref, value: p.value, updated_at: stamp });

  for (const m of loadSchedule().fomc.map((x) => x.date).sort()) {
    if (m >= today) continue;
    const upper = await fedUpperRate(m);
    if (upper !== null) rows.push({ series_key: 'fomc', ref: m, value: upper, updated_at: stamp });
  }
  for (const part of chunk(rows, 500)) {
    const { error } = await db.from('macro_series').upsert(part, { onConflict: 'series_key,ref' });
    if (error) throw new Error(`macro_series 寫入失敗: ${error.message}`);
  }
  seriesFilledOn = today;
  return rows.length;
}
