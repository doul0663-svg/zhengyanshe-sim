import { runUsIndexUpdate } from './us-index';

/** 一次性回補美股指數歷史。用法:npm run backfill-us-index -w @zys/worker [range,預設 2y] */
const r = await runUsIndexUpdate(process.argv[2] ?? '2y');
console.log(`美股指數回補完成:${r.count} 筆`, r.latest);
