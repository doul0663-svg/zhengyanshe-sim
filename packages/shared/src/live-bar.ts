import type { Bar } from './indicators';

/** 即時報價(quotes_live)中畫 K 線需要的欄位 */
export interface LiveQuote {
  price: number | null;
  open: number | null;
  high: number | null;
  low: number | null;
  /** 累積成交量(張) */
  volume: number | null;
  /** 這筆報價寫入資料庫的時間(ISO) */
  updated_at: string;
  /** 報價本身的時間 HH:mm:ss(來源給的成交/揭示時間) */
  quote_time?: string | null;
}

/** 收盤後要把報價當成「今天收盤的 K 棒」,報價時間至少要在這個時間之後(13:30 收盤,留一點緩衝) */
export const FINAL_QUOTE_FROM = '13:25:00';

const taipeiDate = (iso: string) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });

/**
 * 盤中「今天這根 K 棒」:用即時報價的開、高、低、現價、累積量組出來,讓最新一根 K 線跟著報價跳動。
 * 不畫的情況(回傳 null):
 *  - 沒有報價或沒有成交價;
 *  - 報價不是今天的(例如昨天收盤的最後一筆,或服務停了);
 *  - 今天已經有正式日 K(收盤後由每日更新寫入,以正式的為準);
 *  - 還沒開盤:沒有開盤價、也沒有成交量(盤前抓到的是昨天的資料);
 *  - 收盤後(afterClose)但報價時間早於 13:25:收盤前的舊報價,不是今天的收盤狀態。
 * 高低點一定會涵蓋開盤價與現價,避免來源的高低點稍有延遲時 K 棒畫出影線之外。
 */
export function buildLiveBar(q: LiveQuote | null | undefined, lastBarDate: string | null, today: string, afterClose = false): Bar | null {
  if (!q || q.price === null || !(q.price > 0)) return null;
  if (taipeiDate(q.updated_at) !== today) return null;
  if (lastBarDate !== null && lastBarDate >= today) return null;
  if (q.open === null && !((q.volume ?? 0) > 0)) return null;
  // 收盤後只接受「收盤時」的報價:最後一筆停在盤中的舊報價(例如沒人看就沒再更新)不能當成今天的收盤 K 棒
  if (afterClose && (q.quote_time ?? '') < FINAL_QUOTE_FROM) return null;
  const open = q.open ?? q.price;
  return {
    date: today,
    open,
    high: Math.max(q.high ?? q.price, q.price, open),
    low: Math.min(q.low ?? q.price, q.price, open),
    close: q.price,
    volume: q.volume ?? 0,
  };
}
