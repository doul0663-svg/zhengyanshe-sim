import { TRADING_CONFIG } from './config';

/** 價格以「分」(1/100 元)的整數運算,避免浮點誤差。 */
const toCents = (p: number) => Math.round(p * 100);
const fromCents = (c: number) => c / 100;

/** 依股價取得升降單位(元)。 */
export function tickSize(price: number): number {
  if (price < 10) return 0.01;
  if (price < 50) return 0.05;
  if (price < 100) return 0.1;
  if (price < 500) return 0.5;
  if (price < 1000) return 1;
  return 5;
}

/** 價格是否符合升降單位。 */
export function isValidTick(price: number): boolean {
  if (!(price > 0)) return false;
  const tick = toCents(tickSize(price));
  return toCents(price) % tick === 0;
}

/** 以該價位的升降單位,向下取整。 */
export function roundDownToTick(price: number): number {
  const tick = toCents(tickSize(price));
  return fromCents(Math.floor(toCents(price) / tick) * tick);
}

/** 以該價位的升降單位,向上取整。 */
export function roundUpToTick(price: number): number {
  const tick = toCents(tickSize(price));
  return fromCents(Math.ceil(toCents(price) / tick) * tick);
}

/** 漲停價:昨收 ×1.1,依升降單位向下取整。(先以「分」無條件捨去,不能四捨五入,否則 45.045 會被進位成 45.05 而超過真正的漲停價 45.00) */
export function limitUpPrice(prevClose: number): number {
  const raw = Math.floor(toCents(prevClose) * (1 + TRADING_CONFIG.limitPct) + 1e-9) / 100;
  return roundDownToTick(raw);
}

/** 跌停價:昨收 ×0.9,依升降單位向上取整。(先以「分」無條件進位,理由同漲停價) */
export function limitDownPrice(prevClose: number): number {
  const raw = Math.ceil(toCents(prevClose) * (1 - TRADING_CONFIG.limitPct) - 1e-9) / 100;
  return roundUpToTick(raw);
}

/** 現價是否正好在漲停價或跌停價(以昨收算);沒有價格或昨收時回傳 null。 */
export function limitState(price: number | null | undefined, prevClose: number | null | undefined): 'up' | 'down' | null {
  if (price == null || !prevClose || prevClose <= 0) return null;
  const same = (a: number, b: number) => Math.abs(a - b) < 0.005;
  if (same(price, limitUpPrice(prevClose))) return 'up';
  if (same(price, limitDownPrice(prevClose))) return 'down';
  return null;
}
