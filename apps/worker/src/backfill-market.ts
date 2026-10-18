import { parseFuturesDaily, parseInstitutional, parsePcr } from '@zys/shared';
import { db } from './db';

/**
 * 一次性回補市場總覽的歷史資料(期交所網站的「下載」功能,官方公開資料):
 * 台指期日夜盤、三大法人期貨未平倉、Put/Call Ratio。期交所限制單次查詢區間不能超過 1 個月,所以分月抓。
 * 用法:npm run backfill-market -w @zys/worker [月數,預設 6]
 */
const MONTHS = Number(process.argv[2] ?? 6);
const BASE = 'https://www.taifex.com.tw/cht/3';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function postCsv(path: string, params: Record<string, string>): Promise<string[][]> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await sleep(3000); // 對期交所保持間隔
      const res = await fetch(`${BASE}/${path}`, {
        method: 'POST',
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; zhengyanshe-edu/1.0)', 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(params),
        signal: AbortSignal.timeout(60_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = new TextDecoder('big5').decode(await res.arrayBuffer());
      if (text.trimStart().startsWith('<')) throw new Error('期交所回傳的是網頁而不是 CSV(可能查詢條件被拒絕)');
      return text
        .split(/\r?\n/)
        .filter((l) => l.trim())
        .slice(1)
        .map((l) => l.split(','));
    } catch (e) {
      lastErr = e;
      await sleep(2000 * 2 ** attempt);
    }
  }
  throw new Error(`下載失敗 ${path}: ${lastErr instanceof Error ? lastErr.message : lastErr}`);
}

const ymd = (d: Date) => `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${String(d.getUTCDate()).padStart(2, '0')}`;
const compact = (s: string) => s.replace(/\//g, '');

async function upsert(table: string, rows: object[], onConflict: string) {
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await db.from(table).upsert(rows.slice(i, i + 500), { onConflict });
    if (error) throw new Error(`${table} 寫入失敗: ${error.message}`);
  }
}

// 期交所拒絕「結束日期晚於最新資料日」的查詢,所以以資料庫已有的最新交易日為起點
const { data: latest } = await db.from('options_pcr').select('trade_date').order('trade_date', { ascending: false }).limit(1);
const anchor = latest?.[0]?.trade_date ? new Date(`${latest[0].trade_date}T00:00:00Z`) : new Date(Date.now() - 2 * 86_400_000);
let bars = 0;
let inst = 0;
let pcr = 0;

for (let m = 0; m < MONTHS; m++) {
  // 第 m 個「30 天視窗」,由近往遠
  const end = new Date(anchor.getTime() - m * 30 * 86_400_000);
  const start = new Date(end.getTime() - 29 * 86_400_000);
  const range = { queryStartDate: ymd(start), queryEndDate: ymd(end) };
  console.log(`[回補] ${range.queryStartDate} ~ ${range.queryEndDate}`);

  // 台指期日夜盤
  const fut = await postCsv('futDataDown', { down_type: '1', commodity_id: 'TX', commodity_id2: '', ...range });
  const futRaw = fut.map((c) => ({
    Date: compact(c[0] ?? ''),
    Contract: (c[1] ?? '').trim(),
    'ContractMonth(Week)': (c[2] ?? '').trim(),
    Open: c[3],
    High: c[4],
    Low: c[5],
    Last: c[6],
    Volume: c[9],
    SettlementPrice: c[10],
    OpenInterest: c[11],
    TradingSession: (c[17] ?? '').trim(),
  }));
  const futRows = parseFuturesDaily(futRaw).map((b) => ({
    trade_date: b.date, contract: 'TX', session: b.session, open: b.open, high: b.high, low: b.low,
    close: b.close, settle: b.settle, volume: b.volume, open_interest: b.openInterest,
  }));
  await upsert('futures_daily', futRows, 'trade_date,contract,session');
  bars += futRows.length;

  // 三大法人期貨未平倉
  const ic = await postCsv('futContractsDateDown', { ...range, commodityId: 'TXF' });
  const instRaw = ic.map((c) => ({
    Date: compact(c[0] ?? ''),
    ContractCode: (c[1] ?? '').trim(),
    Item: (c[2] ?? '').trim(),
    'OpenInterest(Long)': c[9],
    'OpenInterest(Short)': c[11],
    'OpenInterest(Net)': c[13],
  }));
  const instRows = parseInstitutional(instRaw).map((r) => ({
    trade_date: r.date, contract: r.contract, investor: r.investor, long_oi: r.longOi, short_oi: r.shortOi, net_oi: r.netOi,
  }));
  await upsert('futures_institutional', instRows, 'trade_date,contract,investor');
  inst += instRows.length;

  // Put/Call Ratio(轉成和 openapi JSON 相同的欄位,共用同一個解析器)
  const pc = await postCsv('pcRatioDown', range);
  const pcrJson = JSON.stringify(
    pc.map((c) => ({
      Date: compact(c[0] ?? ''), PutVolume: c[1], CallVolume: c[2], 'PutCallVolumeRatio%': c[3], PutOI: c[4], CallOI: c[5], 'PutCallOIRatio%': c[6],
    })),
  );
  const pcrRows = parsePcr(pcrJson).map((r) => ({
    trade_date: r.date, put_volume: r.putVolume, call_volume: r.callVolume, pcr_volume: r.pcrVolume, put_oi: r.putOi, call_oi: r.callOi, pcr_oi: r.pcrOi,
  }));
  await upsert('options_pcr', pcrRows, 'trade_date');
  pcr += pcrRows.length;
  console.log(`  台指期 ${futRows.length}、法人 ${instRows.length}、PCR ${pcrRows.length} 筆`);
}
console.log(`完成:台指期 ${bars} 筆、法人 ${inst} 筆、PCR ${pcr} 筆`);
