import { parseNum, type DayRow } from './history';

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
