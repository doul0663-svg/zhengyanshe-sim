/** 交易費用與規則設定,集中於此方便日後調整。 */
export const TRADING_CONFIG = {
  /** 手續費率 0.1425% */
  feeRate: 0.001425,
  /** 手續費最低 NT$20 */
  minFee: 20,
  /** 證交稅率(僅賣出) */
  taxRate: { stock: 0.003, etf: 0.001 },
  /** 漲跌幅限制 ±10% */
  limitPct: 0.1,
} as const;
