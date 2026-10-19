/**
 * 證交所 MIS 即時報價解析。格式經 2026-10-18 實測確認。
 * 2026-10-19 發現:個股頂層的 z(最新成交價)常常是 "-",最近一筆成交改放在巢狀的 trade 物件
 * (trade.z 價格、trade.t 時間、trade.v 成交量),只看 z 會讓個股報價永遠是空的。所以價格取 z,沒有時改取 trade.z。
 */

export interface ParsedQuote {
  code: string;
  name: string;
  market: 'tse' | 'otc';
  /** 最近成交價:取 z;z 為 "-" 或空時改取 trade.z;兩者都沒有才是 null */
  price: number | null;
  prevClose: number | null;
  open: number | null;
  high: number | null;
  low: number | null;
  /** 累積成交量(張) */
  volume: number | null;
  bidPrices: number[];
  bidVolumes: number[];
  askPrices: number[];
  askVolumes: number[];
  limitUp: number | null;
  limitDown: number | null;
  /** 報價時間 HH:mm:ss */
  quoteTime: string | null;
  /** 報價日期 YYYYMMDD */
  quoteDate: string | null;
}

const num = (v: unknown): number | null => {
  if (typeof v !== 'string' || v === '' || v === '-') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** "2425.0000_2430.0000_" → [2425, 2430];略過空值與 "-" */
const list = (v: unknown): number[] => {
  if (typeof v !== 'string') return [];
  return v
    .split('_')
    .map(num)
    .filter((n): n is number => n !== null);
};

export function parseMisItem(item: Record<string, unknown>): ParsedQuote | null {
  const code = item.c;
  if (typeof code !== 'string' || code === '') return null;
  const ex = item.ex === 'otc' ? 'otc' : 'tse';
  return {
    code,
    name: typeof item.n === 'string' ? item.n : code,
    market: ex,
    price: num(item.z) ?? num((item.trade as { z?: unknown } | undefined)?.z),
    prevClose: num(item.y),
    open: num(item.o),
    high: num(item.h),
    low: num(item.l),
    volume: num(item.v),
    bidPrices: list(item.b),
    bidVolumes: list(item.g),
    askPrices: list(item.a),
    askVolumes: list(item.f),
    limitUp: num(item.u),
    limitDown: num(item.w),
    quoteTime: typeof item.t === 'string' ? item.t : null,
    quoteDate: typeof item.d === 'string' ? item.d : null,
  };
}

export function parseMisResponse(json: unknown): ParsedQuote[] {
  const arr = (json as { msgArray?: unknown })?.msgArray;
  if (!Array.isArray(arr)) return [];
  return arr.map((i) => parseMisItem(i as Record<string, unknown>)).filter((q): q is ParsedQuote => q !== null);
}

/** 組 ex_ch 參數。指數代號 t00 固定走 tse。 */
export function buildExCh(stocks: { code: string; market: 'tse' | 'otc' }[]): string {
  return stocks.map((s) => `${s.market}_${s.code}.tw`).join('|');
}

/** 切成每批最多 size 檔。 */
export function chunk<T>(items: T[], size = 20): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
