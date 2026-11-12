/** 台股慣例:價格兩位小數、紅漲綠跌。 */

export const fmtPrice = (n: number | null | undefined) =>
  n === null || n === undefined ? '—' : n.toLocaleString('zh-TW', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const fmtInt = (n: number | null | undefined) =>
  n === null || n === undefined ? '—' : Math.round(n).toLocaleString('zh-TW');

/** 金額(元),不帶小數 */
export const fmtMoney = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `NT$ ${fmtInt(n)}`);

export const fmtPct = (n: number | null | undefined) =>
  n === null || n === undefined ? '—' : `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(2)}%`;

export const fmtSigned = (n: number | null | undefined, digits = 2) =>
  n === null || n === undefined
    ? '—'
    : `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toLocaleString('zh-TW', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;

/** 股數 → 「1,500 股(1.5 張)」 */
export const fmtShares = (qty: number) => {
  const lots = qty / 1000;
  return `${fmtInt(qty)} 股(${Number.isInteger(lots) ? lots : lots.toFixed(3)} 張)`;
};

/** 漲停(紅底白字)、跌停(綠底白字)的樣式;沒有漲跌停回傳空字串 */
export const limitChip = (s: 'up' | 'down' | null) => (s === 'up' ? 'rounded bg-up px-1.5 text-white' : s === 'down' ? 'rounded bg-down px-1.5 text-white' : '');

/** 漲跌文字色:紅漲綠跌灰平 */
export const trendColor = (n: number | null | undefined) =>
  !n ? 'text-ink-soft' : n > 0 ? 'text-up' : 'text-down';

/** 日期統一顯示成「2026 10/22」 */
export const fmtYmd = (d: string) => `${d.slice(0, 4)} ${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

export const fmtDateTime = (iso: string) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year} ${p.month}/${p.day} ${p.hour === '24' ? '00' : p.hour}:${p.minute}`;
};
