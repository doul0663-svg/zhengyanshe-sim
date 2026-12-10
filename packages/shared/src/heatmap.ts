import { parseNum, parseRocCompact } from './history';
import type { InstitutionalDay } from './chips';

/**
 * 全市場熱力圖(資金流向):方塊大小 = 成交金額,顏色 = 漲跌幅,或三大法人買賣超金額占成交金額的比例。
 * 資料來源皆為證交所公開資料(STOCK_DAY_ALL、t187ap03_L、T86);全部由程式計算,不附任何買賣建議。
 *
 * 買賣超金額是「買賣超張數 × 1000 × 當日收盤價」的估計值,不是法人實際成交價,只用來比較相對大小。
 */

export const INDUSTRY_NAMES: Record<string, string> = {
  '01': '水泥工業', '02': '食品工業', '03': '塑膠工業', '04': '紡織纖維', '05': '電機機械', '06': '電器電纜',
  '08': '玻璃陶瓷', '09': '造紙工業', '10': '鋼鐵工業', '11': '橡膠工業', '12': '汽車工業', '14': '建材營造',
  '15': '航運業', '16': '觀光餐旅', '17': '金融保險', '18': '貿易百貨', '20': '其他', '21': '化學工業',
  '22': '生技醫療', '23': '油電燃氣', '24': '半導體業', '25': '電腦及週邊設備業', '26': '光電業', '27': '通信網路業',
  '28': '電子零組件業', '29': '電子通路業', '30': '資訊服務業', '31': '其他電子業', '35': '綠能環保', '36': '數位雲端',
  '32': '文化創意業', '33': '農業科技', '37': '運動休閒', '38': '居家生活', '91': '存託憑證',
};

export interface HeatStock {
  code: string;
  name: string;
  /** 產業別代碼(例 '24') */
  industry: string;
  close: number;
  /** 前一日收盤價 = 收盤 − 漲跌 */
  prev: number;
  /** 成交金額(元) */
  value: number;
  /** 三大法人買賣超(張);尚未公布為 null */
  foreign: number | null;
  trust: number | null;
  dealer: number | null;
}

export interface HeatDayRow {
  code: string;
  name: string;
  close: number;
  change: number;
  value: number;
  /** 證交所標「X」不比價(多半是除權息當天),官方漲跌價差給 0,要用前一天收盤價自己算 */
  noCompare?: boolean;
}

/** 證交所 STOCK_DAY_ALL → 當日日期與每檔收盤、漲跌、成交金額。沒有成交(收盤價空白)的略過。 */
export function parseHeatDayAll(json: unknown): { date: string | null; rows: HeatDayRow[] } {
  if (!Array.isArray(json)) return { date: null, rows: [] };
  const rows: HeatDayRow[] = [];
  let date: string | null = null;
  for (const r of json as Record<string, string>[]) {
    const close = parseNum(r.ClosingPrice);
    const change = parseNum(r.Change);
    const value = parseNum(r.TradeValue);
    if (!r.Code || close === null || close <= 0 || change === null || value === null || value <= 0) continue;
    date ??= parseRocCompact(r.Date ?? '');
    rows.push({ code: r.Code.trim(), name: (r.Name ?? '').trim(), close, change, value });
  }
  return { date, rows };
}

/** 證交所 t187ap03_L(上市公司基本資料)→ 代號對應簡稱與產業別代碼 */
export function parseCompanyIndustry(json: unknown): Map<string, { name: string; industry: string }> {
  const out = new Map<string, { name: string; industry: string }>();
  if (!Array.isArray(json)) return out;
  for (const r of json as Record<string, string>[]) {
    const code = r['公司代號']?.trim();
    const industry = r['產業別']?.trim();
    if (code && industry) out.set(code, { name: (r['公司簡稱'] ?? '').trim(), industry });
  }
  return out;
}

/** 合併日行情、公司產業別與法人買賣超。只收有產業別的上市公司(排除 ETF、權證、特別股等),前一日收盤須為正。 */
export function buildHeatStocks(
  day: HeatDayRow[],
  companies: Map<string, { name: string; industry: string }>,
  inst: Map<string, InstitutionalDay> | null,
): HeatStock[] {
  const out: HeatStock[] = [];
  for (const r of day) {
    const c = companies.get(r.code);
    if (!c) continue;
    const prev = r.close - r.change;
    if (prev <= 0) continue;
    const i = inst?.get(r.code);
    out.push({
      code: r.code,
      name: c.name || r.name,
      industry: c.industry,
      close: r.close,
      prev,
      value: r.value,
      // T86 只列出「有法人交易」的股票:法人資料已公布時,沒列出的股票視為當天沒有買賣超(0);尚未公布(inst 為 null)才是 null
      foreign: inst ? (i?.foreign ?? 0) : null,
      trust: inst ? (i?.trust ?? 0) : null,
      dealer: inst ? (i?.dealer ?? 0) : null,
    });
  }
  return out;
}

export const changePct = (s: Pick<HeatStock, 'close' | 'prev'>) => (s.close / s.prev - 1) * 100;

export type FlowMode = 'foreign' | 'trust' | 'dealer' | 'all';

/** 某檔個股在指定法人類別的買賣超金額(元,估計值);尚未公布回傳 null。 */
export function netValue(s: HeatStock, mode: FlowMode): number | null {
  const lots =
    mode === 'foreign' ? s.foreign : mode === 'trust' ? s.trust : mode === 'dealer' ? s.dealer : s.foreign === null || s.trust === null || s.dealer === null ? null : s.foreign + s.trust + s.dealer;
  return lots === null ? null : lots * 1000 * s.close;
}

export interface IndustryAgg {
  industry: string;
  name: string;
  /** 成交金額合計(元) */
  value: number;
  /** 以成交金額加權的平均漲跌幅(%) */
  changePct: number;
  stocks: HeatStock[];
}

/** 依產業彙總,成交金額大的排前面。 */
export function aggregateIndustries(stocks: HeatStock[]): IndustryAgg[] {
  const by = new Map<string, HeatStock[]>();
  for (const s of stocks) (by.get(s.industry) ?? by.set(s.industry, []).get(s.industry)!).push(s);
  const out: IndustryAgg[] = [];
  for (const [industry, list] of by) {
    const value = list.reduce((a, s) => a + s.value, 0);
    const weighted = list.reduce((a, s) => a + changePct(s) * s.value, 0);
    out.push({ industry, name: INDUSTRY_NAMES[industry] ?? `產業 ${industry}`, value, changePct: value ? weighted / value : 0, stocks: [...list].sort((a, b) => b.value - a.value) });
  }
  return out.sort((a, b) => b.value - a.value);
}

/** 產業內某法人類別的買賣超金額合計(元);只要有任何一檔尚未公布就當作沒有資料。 */
export function industryNet(agg: IndustryAgg, mode: FlowMode): number | null {
  let sum = 0;
  for (const s of agg.stocks) {
    const v = netValue(s, mode);
    if (v === null) return null;
    sum += v;
  }
  return sum;
}

// ───────────── 儲存格式(一天一列 jsonb,陣列比物件省空間) ─────────────

export type HeatRow = [code: string, name: string, industry: string, close: number, prev: number, value: number, foreign: number | null, trust: number | null, dealer: number | null];

export const encodeHeat = (stocks: HeatStock[]): HeatRow[] => stocks.map((s) => [s.code, s.name, s.industry, s.close, s.prev, s.value, s.foreign, s.trust, s.dealer]);
export const decodeHeat = (rows: HeatRow[]): HeatStock[] =>
  rows.map(([code, name, industry, close, prev, value, foreign, trust, dealer]) => ({ code, name, industry, close, prev, value, foreign, trust, dealer }));

// ───────────── 方塊圖排版(squarified treemap,Bruls et al. 2000) ─────────────

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * 把 items 依 value 比例切進 rect,每個方塊盡量接近正方形。value ≤ 0 的項目略過。
 * 回傳順序為 value 由大到小;所有方塊面積加總等於 rect 面積。
 */
export function squarify<T>(items: { item: T; value: number }[], rect: Rect): { item: T; rect: Rect }[] {
  const list = items.filter((i) => i.value > 0).sort((a, b) => b.value - a.value);
  const total = list.reduce((a, i) => a + i.value, 0);
  if (!list.length || rect.w <= 0 || rect.h <= 0 || total <= 0) return [];
  const scale = (rect.w * rect.h) / total;
  const sized = list.map((i) => ({ item: i.item, area: i.value * scale }));

  const out: { item: T; rect: Rect }[] = [];
  let { x, y, w, h } = rect;
  let row: typeof sized = [];

  const worst = (r: typeof sized, side: number) => {
    const sum = r.reduce((a, i) => a + i.area, 0);
    const max = Math.max(...r.map((i) => i.area));
    const min = Math.min(...r.map((i) => i.area));
    return Math.max((side * side * max) / (sum * sum), (sum * sum) / (side * side * min));
  };

  const place = (r: typeof sized) => {
    const sum = r.reduce((a, i) => a + i.area, 0);
    if (w >= h) {
      // 在左側切出一條垂直長條,寬 = 面積 ÷ 高
      const stripW = sum / h;
      let cy = y;
      for (const i of r) {
        const ih = i.area / stripW;
        out.push({ item: i.item, rect: { x, y: cy, w: stripW, h: ih } });
        cy += ih;
      }
      x += stripW;
      w -= stripW;
    } else {
      const stripH = sum / w;
      let cx = x;
      for (const i of r) {
        const iw = i.area / stripH;
        out.push({ item: i.item, rect: { x: cx, y, w: iw, h: stripH } });
        cx += iw;
      }
      y += stripH;
      h -= stripH;
    }
  };

  for (const s of sized) {
    const side = Math.min(w, h);
    if (row.length === 0 || worst([...row, s], side) <= worst(row, side)) {
      row.push(s);
    } else {
      place(row);
      row = [s];
    }
  }
  if (row.length) place(row);
  return out;
}
