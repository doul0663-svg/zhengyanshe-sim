import { taipeiParts } from '@zys/shared';
import { isMarketClosed } from './tradingCalendar';

const shift = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const isWeekend = (date: string) => [0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay());

// 台股:週末與休市日(國定假日、颱風假)都不算交易日
const isTwNonTradingDate = (date: string) => isWeekend(date) || isMarketClosed(date);
/** 這一天台股有沒有開市(週末、國定假日、颱風假都算休市) */
export const isTwTradingDate = (date: string) => !isTwNonTradingDate(date);
const lastTwTradingDayOnOrBefore = (date: string) => {
  let d = date;
  while (isTwNonTradingDate(d)) d = shift(d, -1);
  return d;
};

/** 台股期貨/選擇權資料「現在應該已經有」的最新交易日:平日 16:00 後是今天,否則是上一個平日(休市日由交易日曆提供)。 */
export function expectedTwDate(publishHour = 16): string {
  const p = taipeiParts();
  const afterPublish = p.minutesOfDay >= publishHour * 60;
  const base = afterPublish ? p.date : shift(p.date, -1);
  return lastTwTradingDayOnOrBefore(base);
}

// ===== 美國:只看美國的週末與假日,不受台灣休市影響 =====
const pad = (n: number) => String(n).padStart(2, '0');
/** 某年某月的第 n 個星期幾(weekday: 0=日…6=六),n=-1 代表最後一個 */
function nthWeekday(year: number, month: number, weekday: number, n: number): string {
  if (n > 0) {
    const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    return `${year}-${pad(month)}-${pad(1 + ((weekday - first + 7) % 7) + (n - 1) * 7)}`;
  }
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const last = new Date(Date.UTC(year, month - 1, lastDay)).getUTCDay();
  return `${year}-${pad(month)}-${pad(lastDay - ((last - weekday + 7) % 7))}`;
}
/** 固定日期的假日:遇週六提前到週五、遇週日順延到週一(聯邦假日的補假規則) */
function observed(year: number, month: number, day: number): string {
  const iso = `${year}-${pad(month)}-${pad(day)}`;
  const wd = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return wd === 6 ? shift(iso, -1) : wd === 0 ? shift(iso, 1) : iso;
}
/** 美國聯邦假日(公債市場休市,財政部當天不公布殖利率):這些日子「沒有資料」是正常的,不是「尚未更新」 */
function usFederalHolidays(year: number): Set<string> {
  return new Set([
    observed(year, 1, 1), // 元旦
    nthWeekday(year, 1, 1, 3), // 馬丁路德金恩日:1 月第 3 個週一
    nthWeekday(year, 2, 1, 3), // 總統日:2 月第 3 個週一
    nthWeekday(year, 5, 1, -1), // 陣亡將士紀念日:5 月最後一個週一
    observed(year, 6, 19), // 六月節
    observed(year, 7, 4), // 獨立紀念日
    nthWeekday(year, 9, 1, 1), // 勞動節:9 月第 1 個週一
    nthWeekday(year, 10, 1, 2), // 哥倫布日:10 月第 2 個週一
    observed(year, 11, 11), // 退伍軍人節
    nthWeekday(year, 11, 4, 4), // 感恩節:11 月第 4 個週四
    observed(year, 12, 25), // 聖誕節
  ]);
}
const isUsBondHoliday = (date: string) => usFederalHolidays(Number(date.slice(0, 4))).has(date) || (date.slice(5) === '12-31' && usFederalHolidays(Number(date.slice(0, 4)) + 1).has(`${Number(date.slice(0, 4)) + 1}-01-01`));

const lastUsDayOnOrBefore = (date: string, skipHolidays: boolean) => {
  let d = date;
  while (isWeekend(d) || (skipHolidays && isUsBondHoliday(d))) d = shift(d, -1);
  return d;
};
const usBase = () => {
  const p = taipeiParts();
  return shift(p.date, p.minutesOfDay >= 6 * 60 ? -1 : -2);
};

/** 美股指數「現在應該已經有」的最新交易日:台北早上 6 點後是前一天(美國收盤日),之前是前兩天;股市假日另計,這裡只排除週末。 */
export function expectedUsDate(): string {
  return lastUsDayOnOrBefore(usBase(), false);
}

/** 美國公債殖利率「現在應該已經有」的最新日期:同上,但美國聯邦假日(例如退伍軍人節)財政部不公布,要排除。 */
export function expectedUsBondDate(): string {
  return lastUsDayOnOrBefore(usBase(), true);
}
