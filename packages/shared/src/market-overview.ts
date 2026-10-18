/**
 * 市場總覽的純邏輯:期交所資料解析、美國總經數據計算、預期比較。
 * 全部由程式計算;不產生買賣建議。
 */

const num = (v: unknown): number | null => {
  if (v === null || v === undefined) return null;
  const s = String(v).replace(/,/g, '').trim();
  if (s === '' || s === '-' || s.toUpperCase() === 'NULL') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};

/** 'YYYYMMDD' -> 'YYYY-MM-DD';格式不對回傳 null */
export function isoDate(s: string): string | null {
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(s.trim());
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

// ───────────── 台指期日夜盤 ─────────────

export interface FuturesBar {
  date: string;
  session: 'day' | 'night';
  open: number | null;
  high: number | null;
  low: number | null;
  close: number | null;
  settle: number | null;
  volume: number | null;
  openInterest: number | null;
}

type Raw = Record<string, unknown>;

/** 期交所「期貨每日交易行情」:取指定商品的近月合約,日盤(一般)與夜盤(盤後)各一筆。 */
export function parseFuturesDaily(rows: Raw[], contract = 'TX'): FuturesBar[] {
  const pick = new Map<string, Raw>(); // `${date}|${session}` -> 近月那一列
  for (const r of rows) {
    if (r.Contract !== contract) continue;
    const month = String(r['ContractMonth(Week)'] ?? '');
    if (!/^\d{6}$/.test(month)) continue; // 排除週契約(含 W)與價差單
    const date = isoDate(String(r.Date ?? ''));
    const session = r.TradingSession === '一般' ? 'day' : r.TradingSession === '盤後' ? 'night' : null;
    if (!date || !session) continue;
    const key = `${date}|${session}`;
    const cur = pick.get(key);
    if (!cur || month < String(cur['ContractMonth(Week)'])) pick.set(key, r);
  }
  return [...pick.values()].map((r) => ({
    date: isoDate(String(r.Date))!,
    session: r.TradingSession === '一般' ? 'day' : 'night',
    open: num(r.Open),
    high: num(r.High),
    low: num(r.Low),
    close: num(r.Last),
    settle: num(r.SettlementPrice),
    volume: num(r.Volume),
    openInterest: num(r.OpenInterest),
  }));
}

// ───────────── Put/Call Ratio ─────────────

export interface PcrRow {
  date: string;
  putVolume: number;
  callVolume: number;
  pcrVolume: number | null; // 賣權成交量 ÷ 買權成交量(例 0.8875)
  putOi: number | null;
  callOi: number | null;
  pcrOi: number | null;
}

/**
 * 期交所 PutCallRatio。同一個網址會依請求回 CSV(有 BOM)或 JSON,兩種都支援;比率欄位是百分比。
 * 解析不出任何一列時回傳空陣列,呼叫端應視為錯誤(不可靜默當成沒資料)。
 */
export function parsePcr(text: string): PcrRow[] {
  const t = text.replace(/^﻿/, '').trim();
  if (t.startsWith('[')) {
    const rows: PcrRow[] = [];
    for (const r of JSON.parse(t) as Record<string, unknown>[]) {
      const date = isoDate(String(r.Date ?? ''));
      const put = num(r.PutVolume);
      const call = num(r.CallVolume);
      if (!date || put === null || call === null) continue;
      const pv = num(r['PutCallVolumeRatio%']);
      const po = num(r['PutCallOIRatio%']);
      rows.push({
        date,
        putVolume: put,
        callVolume: call,
        pcrVolume: pv === null ? null : Math.round(pv * 100) / 10000,
        putOi: num(r.PutOI),
        callOi: num(r.CallOI),
        pcrOi: po === null ? null : Math.round(po * 100) / 10000,
      });
    }
    return rows;
  }
  return parsePcrCsv(text);
}

/** 期交所 PutCallRatio 的 CSV 版本(有 BOM;比率欄位是百分比)。 */
export function parsePcrCsv(text: string): PcrRow[] {
  const out: PcrRow[] = [];
  const lines = text.replace(/^﻿/, '').split(/\r?\n/);
  for (const line of lines.slice(1)) {
    const c = line.split(',');
    const date = isoDate(c[0] ?? '');
    const put = num(c[1]);
    const call = num(c[2]);
    if (!date || put === null || call === null) continue;
    const pv = num(c[3]);
    const po = num(c[6]);
    out.push({
      date,
      putVolume: put,
      callVolume: call,
      pcrVolume: pv === null ? null : Math.round(pv * 100) / 10000,
      putOi: num(c[4]),
      callOi: num(c[5]),
      pcrOi: po === null ? null : Math.round(po * 100) / 10000,
    });
  }
  return out;
}

// ───────────── 三大法人期貨未平倉 ─────────────

export interface InstitutionalRow {
  date: string;
  contract: string;
  investor: 'foreign' | 'trust' | 'dealer';
  longOi: number | null;
  shortOi: number | null;
  netOi: number | null;
}

const INVESTOR: Record<string, InstitutionalRow['investor']> = { 外資及陸資: 'foreign', 投信: 'trust', 自營商: 'dealer' };

/** 期交所「三大法人-區分各期貨契約」:取指定契約(預設臺股期貨 → contract 'TX')。 */
export function parseInstitutional(rows: Raw[], contractName = '臺股期貨', contract = 'TX'): InstitutionalRow[] {
  const out: InstitutionalRow[] = [];
  for (const r of rows) {
    if (r.ContractCode !== contractName) continue;
    const investor = INVESTOR[String(r.Item ?? '')];
    const date = isoDate(String(r.Date ?? ''));
    if (!investor || !date) continue;
    out.push({
      date,
      contract,
      investor,
      longOi: num(r['OpenInterest(Long)']),
      shortOi: num(r['OpenInterest(Short)']),
      netOi: num(r['OpenInterest(Net)']),
    });
  }
  return out;
}

// ───────────── 美國總經事件 ─────────────

export type MacroKind = 'nfp' | 'unrate' | 'cpi_yoy' | 'cpi_core' | 'fomc';

export interface MacroKindInfo {
  title: string;
  unit: string;
  decimals: number;
  importance: 1 | 2 | 3;
  /** 實際值是否由 BLS 資料算出;FOMC 利率決策改由聯準會聲明稿解析(parseFedTargetRange),所以這裡是 false */
  auto: boolean;
}

export const MACRO_KINDS: Record<MacroKind, MacroKindInfo> = {
  nfp: { title: '美國非農就業人數變動', unit: '千人', decimals: 0, importance: 3, auto: true },
  unrate: { title: '美國失業率', unit: '%', decimals: 1, importance: 3, auto: true },
  cpi_yoy: { title: '美國 CPI 年增率', unit: '%', decimals: 1, importance: 3, auto: true },
  cpi_core: { title: '美國核心 CPI 年增率(不含食品與能源)', unit: '%', decimals: 1, importance: 3, auto: true },
  fomc: { title: 'FOMC 利率決策(聯邦資金利率目標區間上限)', unit: '%', decimals: 2, importance: 3, auto: false },
};

/** event_key 格式:`us_nfp:2026-10`(類型:資料所屬月份);FOMC 為 `us_fomc:2026-10-28`。 */
export function macroEventKey(kind: MacroKind, ref: string): string {
  return `us_${kind}:${ref}`;
}
export function parseMacroEventKey(key: string): { kind: MacroKind; ref: string } | null {
  const m = /^us_([a-z_]+):(.+)$/.exec(key);
  if (!m || !m[1] || !m[2] || !(m[1] in MACRO_KINDS)) return null;
  return { kind: m[1] as MacroKind, ref: m[2] };
}

/** 美東時間(自動處理夏令時間)轉 UTC ISO 字串。date 'YYYY-MM-DD',time 'HH:MM'。 */
export function etToUtcIso(date: string, time: string): string {
  const [y, mo, d] = date.split('-').map(Number) as [number, number, number];
  const [h, mi] = time.split(':').map(Number) as [number, number];
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
  for (const offset of [4, 5]) {
    const cand = new Date(Date.UTC(y, mo - 1, d, h + offset, mi));
    const p = Object.fromEntries(fmt.formatToParts(cand).map((x) => [x.type, x.value]));
    if (Number(p.year) === y && Number(p.month) === mo && Number(p.day) === d && Number(p.hour) === h && Number(p.minute) === mi) {
      return cand.toISOString();
    }
  }
  throw new Error(`無法轉換美東時間: ${date} ${time}`);
}

/** BLS API 的資料轉成 `YYYY-MM` -> 數值 */
export function blsSeriesMap(series: { data: { year: string; period: string; value: string }[] } | undefined): Map<string, number> {
  const m = new Map<string, number>();
  for (const d of series?.data ?? []) {
    if (!/^M(0[1-9]|1[0-2])$/.test(d.period)) continue;
    const v = Number(d.value);
    if (Number.isFinite(v)) m.set(`${d.year}-${d.period.slice(1)}`, v);
  }
  return m;
}

export const prevMonth = (ym: string, back = 1): string => {
  const [y, m] = ym.split('-').map(Number) as [number, number];
  const idx = y * 12 + (m - 1) - back;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, '0')}`;
};

const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

export interface BlsData {
  payroll: Map<string, number>; // CES0000000001 非農就業人數(千人)
  unrate: Map<string, number>; // LNS14000000 失業率(%)
  cpiCoreNsa: Map<string, number>; // CUUR0000SA0L1E 未季調核心 CPI(不含食品與能源,算年增率)
  cpiNsa: Map<string, number>; // CUUR0000SA0 未季調 CPI(算年增率)
}

/** 某個月份的實際值與前值(前一個月份用同一份資料重算)。資料不足回傳 null。 */
export function macroValue(kind: MacroKind, ref: string, d: BlsData): number | null {
  const dec = MACRO_KINDS[kind].decimals;
  switch (kind) {
    case 'nfp': {
      const a = d.payroll.get(ref);
      const b = d.payroll.get(prevMonth(ref));
      return a === undefined || b === undefined ? null : round(a - b, dec);
    }
    case 'unrate': {
      const a = d.unrate.get(ref);
      return a === undefined ? null : round(a, dec);
    }
    case 'cpi_core': {
      const a = d.cpiCoreNsa.get(ref);
      const b = d.cpiCoreNsa.get(prevMonth(ref, 12));
      return a === undefined || b === undefined ? null : round((a / b - 1) * 100, dec);
    }
    case 'cpi_yoy': {
      const a = d.cpiNsa.get(ref);
      const b = d.cpiNsa.get(prevMonth(ref, 12));
      return a === undefined || b === undefined ? null : round((a / b - 1) * 100, dec);
    }
    default:
      return null;
  }
}

export function macroPrevious(kind: MacroKind, ref: string, d: BlsData): number | null {
  return macroValue(kind, prevMonth(ref), d);
}

// ───────────── FOMC 利率決策(聯準會聲明稿) ─────────────

/** 聲明稿網址:決策日當天 14:00 ET 發布,檔名固定為 monetary{YYYYMMDD}a.htm */
export const fomcStatementUrl = (decisionDate: string) =>
  `https://www.federalreserve.gov/newsevents/pressreleases/monetary${decisionDate.replace(/-/g, '')}a.htm`;

/** '3-3/4' -> 3.75、'1/4' -> 0.25、'4' -> 4 */
function fedNumber(s: string): number | null {
  const m = /^(?:(\d+)-)?(?:(\d+)\/(\d+)|(\d+))$/.exec(s.trim());
  if (!m) return null;
  if (m[4] !== undefined) return Number(m[4]);
  const whole = m[1] !== undefined ? Number(m[1]) : 0;
  return whole + Number(m[2]) / Number(m[3]);
}

const FED_NUM = String.raw`(\d+(?:-\d+\/\d+|\/\d+)?)`;

/**
 * 從 FOMC 聲明稿 HTML 解析聯邦資金利率目標區間(例『raise the target range ... by 1/4 percentage point to 3-3/4 to 4 percent』
 * 或『maintain the target range ... at 3-1/2 to 3-3/4 percent』)。找不到或格式不符回傳 null,不猜測。
 */
export function parseFedTargetRange(html: string): { lower: number; upper: number } | null {
  const text = html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ');
  const i = text.indexOf('target range for the federal funds rate');
  if (i < 0) return null;
  const end = text.indexOf('. ', i);
  const sentence = end < 0 ? text.slice(i) : text.slice(i, end);
  const re = new RegExp(`${FED_NUM} to ${FED_NUM} percent(?!age)`, 'g');
  let last: RegExpExecArray | null = null;
  for (let m = re.exec(sentence); m; m = re.exec(sentence)) last = m;
  if (!last) return null;
  const lower = fedNumber(last[1]!);
  const upper = fedNumber(last[2]!);
  if (lower === null || upper === null || upper <= lower) return null;
  return { lower, upper };
}

// ───────────── 預期比較 ─────────────

export type Surprise = 'above' | 'inline' | 'below';

/** 實際值與預期值比大小(先四捨五入到該指標的公布位數)。只描述數字關係,不判斷利多利空。 */
export function compareToForecast(actual: number | null, forecast: number | null, decimals: number): Surprise | null {
  if (actual === null || forecast === null) return null;
  const a = round(actual, decimals);
  const f = round(forecast, decimals);
  return a > f ? 'above' : a < f ? 'below' : 'inline';
}

export const SURPRISE_LABEL: Record<Surprise, string> = { above: '高於預期', inline: '符合預期', below: '低於預期' };

export const SURPRISE_NOTE =
  '「高於 / 低於預期」只是實際值和預期值的數字比較,不代表利多或利空;市場反應還要看預期值本身的出處、其他數據與當時的部位。預期值為幹部手動輸入並註明出處。';

export const PCR_NOTE =
  'Put/Call Ratio = 賣權量 ÷ 買權量。比值高代表賣權相對較多、比值低代表買權相對較多;它是市場部位的描述,不是進出場訊號,過去數字也不保證未來。';

// ───────────── 歷史序列(走勢圖用) ─────────────

export interface SeriesPoint {
  ref: string; // YYYY-MM
  value: number;
}

/** 由 BLS 資料算出最近 months 個月的非農變動、失業率、CPI 年增率與核心 CPI 年增率(各指標有資料的月份才會出現)。 */
export function macroHistory(d: BlsData, months = 36): Record<'nfp' | 'unrate' | 'cpi_yoy' | 'cpi_core', SeriesPoint[]> {
  const out = { nfp: [] as SeriesPoint[], unrate: [] as SeriesPoint[], cpi_yoy: [] as SeriesPoint[], cpi_core: [] as SeriesPoint[] };
  const kinds = [
    ['nfp', d.payroll],
    ['unrate', d.unrate],
    ['cpi_yoy', d.cpiNsa],
    ['cpi_core', d.cpiCoreNsa],
  ] as const;
  for (const [kind, map] of kinds) {
    const latest = [...map.keys()].sort().at(-1);
    if (!latest) continue;
    for (let back = months - 1; back >= 0; back--) {
      const ref = prevMonth(latest, back);
      const v = macroValue(kind, ref, d);
      if (v !== null) out[kind].push({ ref, value: v });
    }
  }
  return out;
}
