import { parseNum } from './history';
import type { Direction, Signal, Strength } from './signals';
import { CHIPS_SIGNAL_TEXTS, fillChipsText } from './chips-texts';

/**
 * 籌碼面:三大法人買賣超(證交所 T86)與融資融券(MI_MARGN)。格式經 2026-10-18 實測確認:
 * - T86 單位為「股」,本專案換算成「張」;外資 = 「外陸資買賣超(不含外資自營商)」+「外資自營商買賣超」。
 * - MI_MARGN 單位本來就是「張」;取「今日餘額」。
 */
export interface ChipRow {
  /** YYYY-MM-DD */
  date: string;
  foreign: number | null;
  trust: number | null;
  dealer: number | null;
  /** 融資餘額(張) */
  margin: number | null;
  /** 融券餘額(張) */
  short: number | null;
}

export interface InstitutionalDay {
  foreign: number;
  trust: number;
  dealer: number;
}
export interface MarginDay {
  margin: number;
  short: number;
}

const lots = (shares: number) => Math.round(shares / 1000);

/** 證交所 T86 → 每檔三大法人買賣超(張)。stat 非 OK(休市或尚未公布)回傳 null。 */
export function parseT86(json: unknown): Map<string, InstitutionalDay> | null {
  const j = json as { stat?: string; data?: string[][] };
  if (j?.stat !== 'OK' || !Array.isArray(j.data)) return null;
  const out = new Map<string, InstitutionalDay>();
  for (const r of j.data) {
    const code = r[0]?.trim();
    const foreignMain = parseNum(r[4]);
    const foreignDealer = parseNum(r[7]);
    const trust = parseNum(r[10]);
    const dealer = parseNum(r[11]);
    if (!code || foreignMain === null || trust === null || dealer === null) continue;
    out.set(code, {
      foreign: lots(foreignMain + (foreignDealer ?? 0)),
      trust: lots(trust),
      dealer: lots(dealer),
    });
  }
  return out;
}

/** 證交所 MI_MARGN → 每檔融資、融券今日餘額(張)。找不到明細表回傳 null。 */
export function parseMargin(json: unknown): Map<string, MarginDay> | null {
  const j = json as { stat?: string; tables?: { title?: string; data?: string[][] }[] };
  if (j?.stat !== 'OK' || !Array.isArray(j.tables)) return null;
  const table = j.tables.find((t) => t.title?.includes('融資融券彙總'));
  if (!table?.data) return null;
  const out = new Map<string, MarginDay>();
  for (const r of table.data) {
    const code = r[0]?.trim();
    const margin = parseNum(r[6]); // 融資今日餘額
    const short = parseNum(r[12]); // 融券今日餘額
    if (!code || margin === null || short === null) continue;
    out.set(code, { margin, short });
  }
  return out;
}

/** 從最後一筆往回數,連續同方向(買超為正、賣超為負)的天數;0 或缺值會中斷。 */
export function streak(values: (number | null)[]): number {
  let n = 0;
  let sign = 0;
  for (let i = values.length - 1; i >= 0; i--) {
    const v = values[i];
    if (v === null || v === undefined || v === 0) break;
    const s = v > 0 ? 1 : -1;
    if (sign === 0) sign = s;
    if (s !== sign) break;
    n++;
  }
  return n * sign;
}

const sumLast = (values: (number | null)[], n: number) =>
  values.slice(-n).reduce<number>((a, b) => a + (b ?? 0), 0);

export interface EntitySummary {
  today: number | null;
  sum5: number;
  sum20: number;
  /** 正數 = 連續買超天數,負數 = 連續賣超天數 */
  streak: number;
}

export interface ChipSummary {
  date: string;
  foreign: EntitySummary;
  trust: EntitySummary;
  dealer: EntitySummary;
  margin: { balance: number | null; change1: number | null; change5Pct: number | null };
  short: { balance: number | null; change1: number | null };
  /** 券資比 = 融券餘額 ÷ 融資餘額(%),融資為 0 時為 null */
  shortRatio: number | null;
}

export function chipSummary(rows: ChipRow[]): ChipSummary | null {
  const last = rows[rows.length - 1];
  if (!last) return null;
  const col = (k: 'foreign' | 'trust' | 'dealer'): EntitySummary => {
    const v = rows.map((r) => r[k]);
    return { today: last[k], sum5: sumLast(v, 5), sum20: sumLast(v, 20), streak: streak(v) };
  };
  const prev = rows[rows.length - 2];
  const prev5 = rows[rows.length - 6];
  const diff = (a: number | null, b: number | null | undefined) => (a === null || b === null || b === undefined ? null : a - b);
  return {
    date: last.date,
    foreign: col('foreign'),
    trust: col('trust'),
    dealer: col('dealer'),
    margin: {
      balance: last.margin,
      change1: diff(last.margin, prev?.margin),
      change5Pct: last.margin !== null && prev5?.margin ? ((last.margin - prev5.margin) / prev5.margin) * 100 : null,
    },
    short: { balance: last.short, change1: diff(last.short, prev?.short) },
    shortRatio: last.margin && last.short !== null ? (last.short / last.margin) * 100 : null,
  };
}

const strengthOfStreak = (days: number): Strength => (days >= 7 ? 3 : days >= 5 ? 2 : 1);

function make(key: string, direction: Direction, strength: Strength, n?: number): Signal {
  const t = CHIPS_SIGNAL_TEXTS[key]!;
  return {
    key,
    category: '籌碼面',
    name: fillChipsText(t.name, n),
    direction,
    strength,
    explanation: fillChipsText(t.explanation, n),
    limitation: fillChipsText(t.limitation, n),
  };
}

/**
 * 籌碼面訊號(規格書 7.4),以最新一筆資料為準。
 * closeByDate 用來判斷「融資增、股價跌」(需要同一段期間的股價)。
 */
export function chipSignals(rows: ChipRow[], closeByDate: Map<string, number>): Signal[] {
  const out: Signal[] = [];
  const last = rows[rows.length - 1];
  if (!last) return out;

  const f = streak(rows.map((r) => r.foreign));
  if (f >= 3) out.push(make('foreign_buy_streak', '偏多', strengthOfStreak(f), f));
  if (f <= -3) out.push(make('foreign_sell_streak', '偏空', strengthOfStreak(-f), -f));

  const t = streak(rows.map((r) => r.trust));
  if (t >= 3) out.push(make('trust_buy_streak', '偏多', strengthOfStreak(t), t));
  if (t <= -3) out.push(make('trust_sell_streak', '偏空', strengthOfStreak(-t), -t));

  if ((last.foreign ?? 0) > 0 && (last.trust ?? 0) > 0) out.push(make('sync_buy', '偏多', 2));

  // 融資增、股價跌:近 5 個交易日融資餘額增加 > 5% 且股價下跌 > 3%
  const prev5 = rows[rows.length - 6];
  if (prev5 && last.margin !== null && prev5.margin) {
    const marginChg = ((last.margin - prev5.margin) / prev5.margin) * 100;
    const p1 = closeByDate.get(last.date);
    const p0 = closeByDate.get(prev5.date);
    if (p1 !== undefined && p0 !== undefined && marginChg > 5 && (p1 / p0 - 1) * 100 < -3) {
      out.push(make('margin_up_price_down', '偏空', 2));
    }
  }

  // 券資比偏高
  if (last.margin && last.short !== null && (last.short / last.margin) * 100 > 30) {
    out.push(make('short_ratio_high', '中性', 1));
  }

  return out;
}
