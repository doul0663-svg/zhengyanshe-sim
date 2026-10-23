import { backfillMarketMargin } from './market-margin';

/** 回補全市場融資融券餘額:npm run backfill-market-margin [交易日數,預設 250];可中斷重跑 */
const days = Number(process.argv[2] ?? 250);
const r = await backfillMarketMargin(days);
console.log(`完成:寫入 ${r.done} 天、跳過 ${r.skipped} 天、失敗 ${r.failed.length} 天`, r.failed.slice(0, 5));
