import { backfillMarketFlows } from './market-flows';

/** 回補全市場法人買賣金額:npm run backfill-flows -w @zys/worker [交易日數,預設 250];可中斷重跑,已有的日期會跳過 */
const days = Number(process.argv[2] ?? 250);
const r = await backfillMarketFlows(days);
console.log(`完成:寫入 ${r.done} 天、跳過 ${r.skipped} 天、失敗 ${r.failed.length} 天`, r.failed.slice(0, 5));
