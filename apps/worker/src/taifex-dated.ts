import { parseFuturesDaily, parseInstitutional, parsePcr, taipeiParts } from '@zys/shared';

/**
 * 期交所網站的「下載」功能(可指定日期區間),比 openapi 的 JSON 更早更新:
 * openapi 的 DailyMarketReportFut 與三大法人期貨常常整天停在前一個交易日(2026-10-19~20 實測)。
 * 期交所拒絕「結束日期晚於最新資料日」的查詢,所以結束日從今天往前試,取第一個被接受的。
 */
const BASE = 'https://www.taifex.com.tw/cht/3';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const compact = (s: string) => s.replace(/\//g, '');

async function postCsv(path: string, params: Record<string, string>): Promise<string[][]> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(`${BASE}/${path}`, {
        method: 'POST',
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; zhengyanshe-edu/1.0)', 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(params),
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = new TextDecoder('big5').decode(await res.arrayBuffer());
      if (text.trimStart().startsWith('<')) throw new Error('期交所回傳的是網頁而不是 CSV(結束日期晚於最新資料日,或查詢被拒絕)');
      return text
        .split(/\r?\n/)
        .filter((l) => l.trim())
        .slice(1)
        .map((l) => l.split(','));
    } catch (e) {
      lastErr = e;
      await sleep(1500);
    }
  }
  throw new Error(`${path}: ${lastErr instanceof Error ? lastErr.message : lastErr}`);
}

const slash = (iso: string) => iso.replaceAll('-', '/');

/** 台指期下載的 CSV → 資料庫列(日盤與夜盤各一筆) */
function futCsvToRows(fut: string[][]): object[] {
  const futRaw = fut.map((c) => ({
    Date: compact(c[0] ?? ''), Contract: (c[1] ?? '').trim(), 'ContractMonth(Week)': (c[2] ?? '').trim(), Open: c[3], High: c[4], Low: c[5], Last: c[6], Volume: c[9],
    SettlementPrice: c[10], OpenInterest: c[11], TradingSession: (c[17] ?? '').trim(),
  }));
  return parseFuturesDaily(futRaw).map((b) => ({
    trade_date: b.date, contract: 'TX', session: b.session, open: b.open, high: b.high, low: b.low, close: b.close, settle: b.settle, volume: b.volume, open_interest: b.openInterest,
  }));
}

/**
 * 台指期日夜盤:結束日期從「今天往後 4 天」開始往前試,取第一個被期交所接受的。
 * 夜盤收盤(凌晨 05:00)後,期交所就會提供「下一個交易日」的夜盤資料,例如週六早上就能查到標為週一的週五夜盤。
 * 全部被拒絕(或查無資料)就回傳空陣列,不影響原本的流程。
 */
async function fetchFuturesForward(today: string): Promise<object[]> {
  for (let fwd = 4; fwd >= 1; fwd--) {
    try {
      const csv = await postCsv('futDataDown', { down_type: '1', commodity_id: 'TX', commodity_id2: '', queryStartDate: slash(shift(today, -6)), queryEndDate: slash(shift(today, fwd)) });
      const rows = futCsvToRows(csv);
      if (rows.length > 0) return rows;
    } catch {
      /* 這個結束日期被拒絕(晚於最新資料日),往前一天再試 */
    }
  }
  return [];
}
const shift = (iso: string, days: number) => new Date(new Date(`${iso}T00:00:00Z`).getTime() + days * 86_400_000).toISOString().slice(0, 10);

export interface DatedTaifex {
  futRows: object[];
  instRows: object[];
  pcrRows: object[];
  endDate: string;
}

/** 近 7 天的台指期日夜盤、三大法人期貨未平倉、PCR(用期交所下載介面)。全部被拒絕就丟出錯誤。 */
export async function fetchDatedTaifex(): Promise<DatedTaifex> {
  const today = taipeiParts().date;
  // 期交所把夜盤算在「下一個交易日」(週五晚上的夜盤標在下週一),結束日期只查到今天會漏掉它,所以先往後多試幾天
  const forwardRows = await fetchFuturesForward(today);
  let lastErr: unknown;
  for (let back = 0; back <= 3; back++) {
    const end = shift(today, -back);
    const range = { queryStartDate: slash(shift(end, -6)), queryEndDate: slash(end) };
    try {
      const fut = await postCsv('futDataDown', { down_type: '1', commodity_id: 'TX', commodity_id2: '', ...range });
      const futRows = [...forwardRows, ...futCsvToRows(fut)];

      await sleep(1500);
      const ic = await postCsv('futContractsDateDown', { ...range, commodityId: 'TXF' });
      const instRaw = ic.map((c) => ({
        Date: compact(c[0] ?? ''), ContractCode: (c[1] ?? '').trim(), Item: (c[2] ?? '').trim(), 'OpenInterest(Long)': c[9], 'OpenInterest(Short)': c[11], 'OpenInterest(Net)': c[13],
      }));
      const instRows = parseInstitutional(instRaw).map((r) => ({ trade_date: r.date, contract: r.contract, investor: r.investor, long_oi: r.longOi, short_oi: r.shortOi, net_oi: r.netOi }));

      await sleep(1500);
      const pc = await postCsv('pcRatioDown', range);
      const pcrJson = JSON.stringify(pc.map((c) => ({ Date: compact(c[0] ?? ''), PutVolume: c[1], CallVolume: c[2], 'PutCallVolumeRatio%': c[3], PutOI: c[4], CallOI: c[5], 'PutCallOIRatio%': c[6] })));
      const pcrRows = parsePcr(pcrJson).map((r) => ({
        trade_date: r.date, put_volume: r.putVolume, call_volume: r.callVolume, pcr_volume: r.pcrVolume, put_oi: r.putOi, call_oi: r.callOi, pcr_oi: r.pcrOi,
      }));
      if (futRows.length === 0 && instRows.length === 0 && pcrRows.length === 0) throw new Error('下載內容解析不出任何資料');
      return { futRows, instRows, pcrRows, endDate: end };
    } catch (e) {
      lastErr = e;
      await sleep(1500);
    }
  }
  throw new Error(`期交所下載介面全部失敗:${lastErr instanceof Error ? lastErr.message : lastErr}`);
}
