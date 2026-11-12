import { supabase } from './supabase/client';

/** 休市日(國定假日、颱風假等,由 trading_calendar 資料表提供)。網頁一進來先載入,判斷「資料是不是過期」時要排除這些日子。 */
let closed = new Set<string>();

export const isMarketClosed = (date: string) => closed.has(date);

export async function loadClosedDates(): Promise<void> {
  try {
    const since = new Date(Date.now() - 90 * 86_400_000).toISOString().slice(0, 10);
    const { data } = await supabase.from('trading_calendar').select('date').eq('is_open', false).gte('date', since);
    closed = new Set((data ?? []).map((r) => String(r.date)));
  } catch {
    /* 讀不到就只用週末判斷 */
  }
}
