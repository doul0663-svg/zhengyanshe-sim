/**
 * 美股指數(S&P 500、費城半導體、那斯達克、羅素 2000)每日收盤資料的解析與計算。
 * 資料來源是 Yahoo Finance 的圖表介面(非官方、沒有授權條款),只取每日開高低收,每天更新一次,僅供教學呈現。
 * 來源集中在 worker 的 us-index.ts,之後要換成有授權的來源只需改那個檔案。
 */

export const US_INDICES = [
  { key: 'spx', symbol: '^GSPC', name: 'S&P 500' },
  { key: 'sox', symbol: '^SOX', name: '費城半導體' },
  { key: 'ixic', symbol: '^IXIC', name: '那斯達克綜合' },
  { key: 'rut', symbol: '^RUT', name: '羅素 2000' },
] as const;

export type UsIndexKey = (typeof US_INDICES)[number]['key'];

export interface UsBar {
  /** 美國交易日 YYYY-MM-DD */
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
}

/**
 * Yahoo chart API 回應 → 每日 K 線。時間戳加上交易所時區偏移(gmtoffset)換算成當地日期;
 * 開高低收任何一個缺值(例如休市日)的那天略過。同一天出現兩筆時(盤中即時那根和前一根換算成同一個日期)只留最後一筆,
 * 否則一次寫入兩筆同日期的資料,資料庫會整批拒絕(HTTP 500)。
 */
export function parseYahooChart(json: unknown): UsBar[] {
  const r = (json as { chart?: { result?: { meta?: { gmtoffset?: number }; timestamp?: number[]; indicators?: { quote?: Record<string, (number | null)[]>[] } }[] } })?.chart?.result?.[0];
  const ts = r?.timestamp;
  const q = r?.indicators?.quote?.[0];
  if (!r || !ts || !q) return [];
  const off = r.meta?.gmtoffset ?? 0;
  const byDate = new Map<string, UsBar>();
  ts.forEach((t, i) => {
    const o = q.open?.[i];
    const h = q.high?.[i];
    const l = q.low?.[i];
    const c = q.close?.[i];
    if (typeof o !== 'number' || typeof h !== 'number' || typeof l !== 'number' || typeof c !== 'number') return;
    const r2 = (v: number) => Math.round(v * 100) / 100; // Yahoo 回傳單精度浮點數(例 7659.43994…),存到小數 2 位
    const date = new Date((t + off) * 1000).toISOString().slice(0, 10);
    byDate.set(date, { date, open: r2(o), high: r2(h), low: r2(l), close: r2(c) });
  });
  return [...byDate.values()];
}

/** 現在的美東日期與分鐘數(自動處理夏令時間) */
function newYorkNow(now: Date): { date: string; minutes: number } {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(now)
      .map((x) => [x.type, x.value]),
  );
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

/**
 * 美股收盤前抓到的「今天」那根是盤中暫時價格,不是收盤。美東時間今天且還沒過 16:05 的那根要丟掉。
 * (週末與假日 Yahoo 不會產生當天的 K 線,所以只需處理「日期等於美東今天」的情況。)
 */
export function dropUnfinishedBar(bars: UsBar[], now: Date): UsBar[] {
  const ny = newYorkNow(now);
  return bars.filter((b) => !(b.date === ny.date && ny.minutes < 16 * 60 + 5));
}

/** 最新收盤與較前一日的漲跌(點數、百分比);少於兩根回傳 null。 */
export function latestChange(bars: { close: number }[]): { close: number; change: number; pct: number } | null {
  if (bars.length < 2) return null;
  const last = bars[bars.length - 1]!.close;
  const prev = bars[bars.length - 2]!.close;
  return { close: last, change: last - prev, pct: (last / prev - 1) * 100 };
}

/** 把一條收盤序列換算成起點 = 100(給多個指數放在同一張圖比較相對表現)。第一個非正數之前的值為 null。 */
export function rebase100(values: (number | null)[]): (number | null)[] {
  let base: number | null = null;
  return values.map((v) => {
    if (v === null || v <= 0) return null;
    base ??= v;
    return (v / base) * 100;
  });
}

export const US_INDEX_NOTE =
  '美股指數為每日收盤資料(資料來源:Yahoo Finance,非官方介面,僅供教學參考,可能延遲或有誤),日期為美國交易日。指數是價格指數,不含股息;圖表只呈現歷史走勢,不構成買賣建議。';
