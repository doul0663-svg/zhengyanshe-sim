/**
 * 原油(期貨與現貨)與美國公債殖利率的解析與說明文字。純函式,沒有網路與資料庫。
 *  - 期貨(WTI、布蘭特):Yahoo Finance 圖表介面的近月連續合約(非官方,僅供教學參考),解析沿用 us-index 的 parseYahooChart。
 *  - 現貨(WTI 庫欣、布蘭特歐洲):美國能源資訊署(EIA)公布的每日現貨價格,通常有 1 到數日的延遲。
 *  - 公債:美國財政部每日公布的殖利率曲線(Par Yield Curve)。
 */

export const OIL_SERIES = [
  { key: 'wti_fut', name: 'WTI 原油期貨(近月)', kind: 'futures', unit: '美元/桶', source: 'Yahoo Finance(非官方,僅供教學參考)', symbol: 'CL=F', note: '美國西德州中級原油(WTI)在紐約商業交易所的近月期貨,是北美原油價格最主要的標竿。連續合約換月時價格可能出現跳空,不代表真實漲跌。' },
  { key: 'wti_spot', name: 'WTI 原油現貨', kind: 'spot', unit: '美元/桶', source: '美國能源資訊署(EIA)', symbol: 'RWTC', note: '美國奧克拉荷馬州庫欣(Cushing, OK)的 WTI 現貨價格(FOB)。官方資料有 1 到數日的延遲,和期貨的差距稱為基差。' },
  { key: 'brent_fut', name: '布蘭特原油期貨(近月)', kind: 'futures', unit: '美元/桶', source: 'Yahoo Finance(非官方,僅供教學參考)', symbol: 'BZ=F', note: '以布蘭特原油為標的的近月期貨,布蘭特是歐洲、非洲與亞洲多數原油交易的定價標竿,也是全球最常被引用的國際油價。連續合約換月時價格可能出現跳空。' },
  { key: 'brent_spot', name: '布蘭特原油現貨', kind: 'spot', unit: '美元/桶', source: '美國能源資訊署(EIA)', symbol: 'RBRTE', note: '歐洲布蘭特(Europe Brent)現貨價格(FOB)。官方資料有 1 到數日的延遲。' },
] as const;
export type OilKey = (typeof OIL_SERIES)[number]['key'];

/** 匯率(和原油期貨同一個來源與資料表) */
export const FX_USDTWD = { key: 'usdtwd', symbol: 'TWD=X', name: '美元兌新台幣', source: 'Yahoo Finance(非官方,僅供教學參考)', note: '1 美元可以換多少新台幣。數字變大代表新台幣貶值、變小代表新台幣升值。這是國際外匯市場的收盤報價,和臺灣銀行牌告匯率不完全相同。' } as const;

/** 黃金(和原油期貨同一個來源與資料表) */
export const GOLD_FUT = {
  key: 'gold_fut',
  symbol: 'GC=F',
  name: '黃金期貨（COMEX 近月）',
  unit: '美元/盎司',
  source: 'Yahoo Finance(非官方,僅供教學參考)',
  note: '紐約商品交易所(COMEX)的黃金近月期貨,是國際金價最常被引用的報價,單位是每金衡盎司(約 31.1 公克)的美元價格。連續合約換月時價格可能出現跳空,不代表真實漲跌。',
} as const;

/** 1 金衡盎司 = 31.1034768 公克;台灣習慣的 1 台錢 = 3.75 公克 */
export const GRAMS_PER_TROY_OZ = 31.1034768;
export const GRAMS_PER_TAI_CHIEN = 3.75;

/** 美元/盎司 × 美元兌新台幣 → 新台幣/公克(換算值,不是任何銀行的牌價) */
export function goldTwdPerGram(usdPerOz: number, usdTwd: number): number {
  return (usdPerOz * usdTwd) / GRAMS_PER_TROY_OZ;
}

/** 美國公債各天期:資料欄位名稱、顯示名稱,以及「這個天期代表什麼」的說明 */
export const TREASURY_TENORS = [
  { key: '3m', header: '3 Mo', name: '3 個月期', role: '短期利率的代表,最貼近聯準會的政策利率,也是貨幣市場的基準。' },
  { key: '2y', header: '2 Yr', name: '2 年期', role: '對聯準會未來升息、降息的預期最敏感,常用來觀察市場怎麼看政策走向。' },
  { key: '5y', header: '5 Yr', name: '5 年期', role: '中期利率的代表,企業與消費者的中期借款成本常參考它。' },
  { key: '10y', header: '10 Yr', name: '10 年期', role: '市場公認的長期「無風險利率」標竿;股票估值折現、房貸利率與公司債定價,常以它為基準。' },
  { key: '30y', header: '30 Yr', name: '30 年期', role: '最長天期,反映市場對長期通膨與政府債務的看法。' },
] as const;
export type TreasuryKey = (typeof TREASURY_TENORS)[number]['key'];

/** 所有要儲存的天期(顯示用的 5 個之外,多存幾個方便之後擴充) */
export const TREASURY_STORE: Record<string, string> = {
  '1 Mo': '1m', '3 Mo': '3m', '6 Mo': '6m', '1 Yr': '1y', '2 Yr': '2y', '3 Yr': '3y', '5 Yr': '5y', '7 Yr': '7y', '10 Yr': '10y', '20 Yr': '20y', '30 Yr': '30y',
};

export const TREASURY_SPREAD_NOTE =
  '10 年期減 2 年期的殖利率差(單位:個基點 bp,1 bp = 0.01 個百分點)。利差轉為負值稱為「殖利率曲線倒掛」,歷史上常被當作景氣放緩的參考觀察,但它不能預測發生的時間,也不保證會發生。';

export interface DailyClose {
  date: string;
  close: number;
}

const MONTHS: Record<string, number> = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };

/**
 * EIA 現貨價格頁面(LeafHandler.ashx?n=pet&s=rwtc&f=d)→ 每日價格。
 * 頁面一週一列:「2026 Oct-12 to Oct-16」後面接週一到週五的 5 個價格,假日是空白格。
 * 跨年的週(例如 2025 Dec-29 to Jan- 2)以起始日的年份往後算。
 */
export function parseEiaSpotHtml(html: string): DailyClose[] {
  const out: DailyClose[] = [];
  const rowRe = /<td class='B6'>(?:&nbsp;)*\s*(\d{4}) (\w{3})-\s*(\d{1,2}) to (\w{3})-\s*(\d{1,2})<\/td>([\s\S]*?)<\/tr>/g;
  for (const m of html.matchAll(rowRe)) {
    const year = Number(m[1]);
    const month = MONTHS[m[2]!];
    const day = Number(m[3]);
    if (!month) continue;
    const cells = [...m[6]!.matchAll(/<td class='B3'>([^<]*)<\/td>/g)].map((c) => c[1]!.trim());
    const start = Date.UTC(year, month - 1, day);
    cells.slice(0, 5).forEach((c, i) => {
      const v = Number(c);
      if (c === '' || !Number.isFinite(v)) return;
      out.push({ date: new Date(start + i * 86_400_000).toISOString().slice(0, 10), close: v });
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export interface YieldRow {
  date: string;
  tenor: string;
  yield: number;
}

/** 美國財政部殖利率曲線 CSV(日期 MM/DD/YYYY,欄位 1 Mo、3 Mo、…、30 Yr)→ 每個天期每天一列。沒有數值的格子略過。 */
export function parseTreasuryCsv(csv: string): YieldRow[] {
  const lines = csv.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];
  const header = lines[0]!.split(',').map((h) => h.replace(/"/g, '').trim());
  const out: YieldRow[] = [];
  for (const line of lines.slice(1)) {
    const cells = line.split(',').map((c) => c.replace(/"/g, '').trim());
    const d = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(cells[0] ?? '');
    if (!d) continue;
    const date = `${d[3]}-${d[1]}-${d[2]}`;
    header.forEach((h, i) => {
      const tenor = TREASURY_STORE[h];
      const v = Number(cells[i]);
      if (!tenor || cells[i] === '' || cells[i] === undefined || !Number.isFinite(v)) return;
      out.push({ date, tenor, yield: v });
    });
  }
  return out;
}
