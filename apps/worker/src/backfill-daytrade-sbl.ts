import { backfillDayTradeSbl } from './daytrade-sbl';

/** 回補個股當沖與借券賣出:npm run backfill-daytrade-sbl [交易日數,預設 60];可中斷重跑,已有的日期會跳過 */
const days = Number(process.argv[2] ?? 60);
const r = await backfillDayTradeSbl(days);
console.log(`完成:寫入 ${r.done} 天、跳過 ${r.skipped} 天、失敗 ${r.failed.length} 天`, r.failed.slice(0, 5));
