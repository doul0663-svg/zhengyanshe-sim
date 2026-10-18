import { TRADING_CONFIG } from './config';

export type Side = 'buy' | 'sell';

/** 手續費:成交金額 ×0.1425%,最低 NT$20,四捨五入至整數。 */
export function calcFee(price: number, quantity: number): number {
  const amount = price * quantity;
  return Math.max(TRADING_CONFIG.minFee, Math.round(amount * TRADING_CONFIG.feeRate));
}

/** 證交稅:僅賣出收取;股票 0.3%、ETF 0.1%,四捨五入至整數。 */
export function calcTax(side: Side, price: number, quantity: number, isEtf: boolean): number {
  if (side !== 'sell') return 0;
  const rate = isEtf ? TRADING_CONFIG.taxRate.etf : TRADING_CONFIG.taxRate.stock;
  return Math.round(price * quantity * rate);
}

/** 買進總支出(成交金額 + 手續費);賣出淨收入(成交金額 − 手續費 − 證交稅)。 */
export function settlementAmount(
  side: Side,
  price: number,
  quantity: number,
  isEtf: boolean,
): { gross: number; fee: number; tax: number; net: number } {
  const gross = Math.round(price * quantity);
  const fee = calcFee(price, quantity);
  const tax = calcTax(side, price, quantity, isEtf);
  const net = side === 'buy' ? gross + fee : gross - fee - tax;
  return { gross, fee, tax, net };
}
