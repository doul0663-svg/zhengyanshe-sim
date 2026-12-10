import { db } from './db';

/**
 * 交易日曆(trading_calendar):
 * 1) syncHolidays:同步證交所公布的休市日(官方 holidaySchedule),已列為休市的日期寫成 is_open=false。
 * 2) detectClosure:颱風假等「臨時休市」不在官方休市表裡。當天收盤後最後一次抓不到資料時,
 *    若證交所官方的每日市場成交資訊(FMTQIK)能正常讀取、而且最新一筆日期早於這一天,就判定當天休市並記錄下來。
 *    (官方資料讀不到時不判斷,避免來源故障被誤認成休市。)
 */

const rocToIso = (d: string) => {
  const s = String(d).trim();
  const y = Number(s.slice(0, s.length - 4)) + 1911;
  return `${y}-${s.slice(-4, -2)}-${s.slice(-2)}`;
};

interface Holiday {
  Name: string;
  Date: string;
}

/** 「開始交易日」「最後交易日」是營業日(只是提醒),其餘列在休市表的都是休市 */
export function isClosedEntry(name: string): boolean {
  return !/開始交易|最後交易/.test(name);
}

export async function syncHolidays(): Promise<number> {
  const res = await fetch('https://openapi.twse.com.tw/v1/holidaySchedule/holidaySchedule', { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`holidaySchedule HTTP ${res.status}`);
  const list = (await res.json()) as Holiday[];
  const rows = list
    .filter((h) => /^\d{6,7}$/.test(String(h.Date).trim()) && isClosedEntry(h.Name))
    .map((h) => ({ date: rocToIso(h.Date), is_open: false, note: h.Name.replace(/<[^>]*>/g, '').slice(0, 60) }));
  if (rows.length === 0) return 0;
  const { error } = await db.from('trading_calendar').upsert(rows, { onConflict: 'date' });
  if (error) throw new Error(`寫入交易日曆失敗:${error.message}`);
  return rows.length;
}

/** 日曆是空的(第一次)時,先同步一次官方休市表 */
export async function ensureCalendar(): Promise<void> {
  const { count } = await db.from('trading_calendar').select('date', { count: 'exact', head: true });
  if ((count ?? 0) > 0) return;
  try {
    const n = await syncHolidays();
    console.log(`[交易日曆] 已同步官方休市日 ${n} 筆`);
  } catch (e) {
    console.error('[交易日曆] 同步失敗(之後再試):', e instanceof Error ? e.message : e);
  }
}

/** 證交所官方「每日市場成交資訊」目前最新一筆的日期(YYYY-MM-DD);讀不到回傳 null */
async function latestOfficialTradeDate(): Promise<string | null> {
  try {
    const res = await fetch('https://openapi.twse.com.tw/v1/exchangeReport/FMTQIK', { signal: AbortSignal.timeout(30_000) });
    if (!res.ok) return null;
    const list = (await res.json()) as { Date?: string }[];
    const last = list.at(-1)?.Date;
    return last && /^\d{6,7}$/.test(String(last)) ? rocToIso(String(last)) : null;
  } catch {
    return null;
  }
}

/** 這一天(平日)官方確認沒有交易 → 寫入日曆為休市,回傳 true */
export async function detectClosure(date: string): Promise<boolean> {
  const { count, error: indexError } = await db.from('index_daily').select('date', { count: 'exact', head: true }).eq('date', date);
  if (indexError || (count ?? 0) > 0) return false;
  const latest = await latestOfficialTradeDate();
  if (!latest || latest >= date) return false;
  const { error } = await db.from('trading_calendar').upsert({ date, is_open: false, note: '無交易(颱風假或臨時休市,依證交所官方資料判斷)' }, { onConflict: 'date' });
  if (error) {
    console.error('[交易日曆] 寫入休市失敗:', error.message);
    return false;
  }
  console.log(`[交易日曆] ${date} 判定休市(官方最新交易日是 ${latest})`);
  return true;
}
