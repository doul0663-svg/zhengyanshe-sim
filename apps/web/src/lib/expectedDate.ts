import { taipeiParts } from '@zys/shared';

const shift = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
import { isMarketClosed } from './tradingCalendar';

// 週末與休市日(國定假日、颱風假)都不算交易日
const isWeekendDate = (date: string) => [0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay()) || isMarketClosed(date);
const lastWeekdayOnOrBefore = (date: string) => {
  let d = date;
  while (isWeekendDate(d)) d = shift(d, -1);
  return d;
};

/** 台股期貨/選擇權資料「現在應該已經有」的最新交易日:平日 16:00 後是今天,否則是上一個平日(休市日由交易日曆提供)。 */
export function expectedTwDate(publishHour = 16): string {
  const p = taipeiParts();
  const afterPublish = p.minutesOfDay >= publishHour * 60;
  const base = afterPublish ? p.date : shift(p.date, -1);
  return lastWeekdayOnOrBefore(base);
}

/** 美股指數「現在應該已經有」的最新交易日:台北早上 6 點後是前一天(美國收盤日),之前是前兩天。 */
export function expectedUsDate(): string {
  const p = taipeiParts();
  const base = shift(p.date, p.minutesOfDay >= 6 * 60 ? -1 : -2);
  return lastWeekdayOnOrBefore(base);
}
