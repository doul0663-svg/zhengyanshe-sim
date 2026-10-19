/** 台北時間工具。所有排程與盤中判斷一律用 Asia/Taipei。 */

export interface TaipeiParts {
  /** YYYY-MM-DD */
  date: string;
  hour: number;
  minute: number;
  second: number;
  /** 0 = 週日 … 6 = 週六 */
  weekday: number;
  minutesOfDay: number;
}

const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Taipei',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
  weekday: 'short',
});

const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export function taipeiParts(d: Date = new Date()): TaipeiParts {
  const p: Record<string, string> = {};
  for (const part of fmt.formatToParts(d)) p[part.type] = part.value;
  const hour = Number(p.hour);
  const minute = Number(p.minute);
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    hour,
    minute,
    second: Number(p.second),
    weekday: WEEKDAYS[p.weekday ?? ''] ?? 0,
    minutesOfDay: hour * 60 + minute,
  };
}

export const MARKET_OPEN_MIN = 9 * 60; // 09:00
export const MARKET_CLOSE_MIN = 13 * 60 + 30; // 13:30

export const isWeekend = (p: TaipeiParts) => p.weekday === 0 || p.weekday === 6;

/**
 * 盤中撮合時段:09:00 起至 13:30:59。
 * 包含 13:30 這一分鐘,是為了抓到收盤最後一盤的成交價。
 */
export const isMarketHours = (p: TaipeiParts) =>
  p.minutesOfDay >= MARKET_OPEN_MIN && p.minutesOfDay <= MARKET_CLOSE_MIN;

/** 收盤後(13:31 起):未成交委託應標記失效。 */
export const isAfterClose = (p: TaipeiParts) => p.minutesOfDay > MARKET_CLOSE_MIN;

/** 手機等「只在需要時才開」的主機使用的自動執行時段:平日 08:00 – 13:45(含開盤前準備與收盤後的委託失效、資產快照)。 */
export const AUTO_RUN_START_MIN = 8 * 60;
export const AUTO_RUN_END_MIN = 13 * 60 + 45;
export const inAutoRunWindow = (p: TaipeiParts) => !isWeekend(p) && p.minutesOfDay >= AUTO_RUN_START_MIN && p.minutesOfDay < AUTO_RUN_END_MIN;
