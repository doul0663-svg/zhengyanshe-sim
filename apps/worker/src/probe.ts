import { buildExCh, parseMisResponse } from '@zys/shared';

/** 手動驗證 MIS 即時報價:npm run probe:mis */
const exCh = buildExCh([
  { code: 't00', market: 'tse' },
  { code: '2330', market: 'tse' },
  { code: '6488', market: 'otc' },
]);
const url = `https://mis.twse.com.tw/stock/api/getStockInfo.jsp?ex_ch=${exCh}&json=1&delay=0`;
const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; zhengyanshe-edu/1.0)' } });
const quotes = parseMisResponse(await res.json());
for (const q of quotes) {
  console.log(`${q.code} ${q.name} 價 ${q.price} 昨收 ${q.prevClose} 漲停 ${q.limitUp} 跌停 ${q.limitDown} 時間 ${q.quoteTime}`);
}
