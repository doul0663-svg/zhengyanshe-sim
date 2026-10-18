import { monthsBack, updateIndexMonths } from './index-daily';

/** 一次性回補加權指數歷史(證交所 MI_5MINS_HIST,逐月)。用法:npm run backfill-index -w @zys/worker [月數,預設 15] */
const months = Number(process.argv[2] ?? 15);
const today = new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10);
const list = Array.from({ length: months }, (_, i) => monthsBack(today, i)).reverse();
const r = await updateIndexMonths(list);
console.log(`加權指數回補完成:${r.count} 筆,最新 ${r.latest}`);
