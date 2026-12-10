import { parseNum, type DayRow } from './history';
import type { HeatDayRow } from './heatmap';

/**
 * 證交所 MI_INDEX(每日收盤行情,一次含全部上市證券的單日資料)→ 每檔的日 K。
 * 回補一年只需要約 260 次請求(每個交易日一次),比逐檔逐月查詢快得多。
 * 欄位依標題名稱找位置(不寫死欄位順序);沒有成交(價格是 "--")或資料不完整的證券略過。
 * 成交股數換算成張(÷1000)。
 */
export function parseMiIndexDay(json: unknown): { date: string | null; rows: DayRow[] } {
  const j = json as { stat?: string; date?: string; tables?: { title?: string; fields?: string[]; data?: unknown[][] }[] };
  if (j?.stat !== 'OK' || !Array.isArray(j.tables)) return { date: null, rows: [] };
  const table = j.tables.find((t) => typeof t.title === 'string' && t.title.includes('每日收盤行情'));
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(String(j.date ?? ''));
  const date = m ? `${m[1]}-${m[2]}-${m[3]}` : null;
  if (!table || !Array.isArray(table.fields) || !Array.isArray(table.data) || !date) return { date, rows: [] };

  const idx = (name: string) => table.fields!.indexOf(name);
  const [iCode, iVol, iOpen, iHigh, iLow, iClose] = ['證券代號', '成交股數', '開盤價', '最高價', '最低價', '收盤價'].map(idx);
  if ([iCode, iVol, iOpen, iHigh, iLow, iClose].some((i) => i === undefined || i < 0)) return { date, rows: [] };

  const rows: DayRow[] = [];
  for (const r of table.data) {
    const code = String(r[iCode!] ?? '').trim();
    const shares = parseNum(r[iVol!]);
    const open = parseNum(r[iOpen!]);
    const high = parseNum(r[iHigh!]);
    const low = parseNum(r[iLow!]);
    const close = parseNum(r[iClose!]);
    if (!code || shares === null || open === null || high === null || low === null || close === null) continue;
    if (close <= 0) continue;
    rows.push({ code, bar: { date, open, high, low, close, volume: Math.round(shares / 1000) } });
  }
  return { date, rows };
}

/**
 * 證交所 MI_INDEX → 熱力圖要用的每檔收盤、漲跌、成交金額(和 parseHeatDayAll 同樣的格式)。
 * 漲跌方向在「漲跌(+/-)」欄(內容是含 + 或 − 的 HTML),價差在「漲跌價差」欄。
 * 為什麼用它:openapi 的 STOCK_DAY_ALL 常常比 MI_INDEX 晚很多才換成新的一天。
 */
export function parseMiIndexHeat(json: unknown): { date: string | null; rows: HeatDayRow[] } {
  const j = json as { stat?: string; date?: string; tables?: { title?: string; fields?: string[]; data?: unknown[][] }[] };
  if (j?.stat !== 'OK' || !Array.isArray(j.tables)) return { date: null, rows: [] };
  const table = j.tables.find((t) => typeof t.title === 'string' && t.title.includes('每日收盤行情'));
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(String(j.date ?? ''));
  const date = m ? `${m[1]}-${m[2]}-${m[3]}` : null;
  if (!table || !Array.isArray(table.fields) || !Array.isArray(table.data) || !date) return { date, rows: [] };
  const idx = (name: string) => table.fields!.indexOf(name);
  const [iCode, iName, iValue, iClose, iSign, iDiff] = ['證券代號', '證券名稱', '成交金額', '收盤價', '漲跌(+/-)', '漲跌價差'].map(idx);
  if ([iCode, iName, iValue, iClose, iSign, iDiff].some((i) => i === undefined || i < 0)) return { date, rows: [] };
  const rows: HeatDayRow[] = [];
  for (const r of table.data) {
    const code = String(r[iCode!] ?? '').trim();
    const close = parseNum(r[iClose!]);
    const diff = parseNum(r[iDiff!]);
    const value = parseNum(r[iValue!]);
    if (!code || close === null || close <= 0 || diff === null || value === null || value <= 0) continue;
    const sign = String(r[iSign!] ?? '');
    const change = sign.includes('-') ? -Math.abs(diff) : Math.abs(diff);
    // 「X」= 不比價(除權息等),官方價差是 0,不能當成平盤
    const noCompare = sign.replace(/<[^>]*>/g, '').trim().toUpperCase() === 'X';
    rows.push({ code, name: String(r[iName!] ?? '').trim(), close, change, value, ...(noCompare ? { noCompare } : {}) });
  }
  return { date, rows };
}
