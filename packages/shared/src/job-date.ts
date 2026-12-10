/**
 * 收盤後工作(日 K、法人、估值、融資券…)「處理哪一天的資料」與「某一天是否已經做過」的判斷。
 * GitHub 的排程常常延遲數小時,所以工作可能拖到隔天凌晨才執行:此時處理的應該是前一天的資料。
 */

/** 'YYYY-MM-DD' 的前一天 */
export const previousDate = (d: string): string => new Date(new Date(`${d}T00:00:00Z`).getTime() - 86_400_000).toISOString().slice(0, 10);

/** 台北時間 13:30(收盤)之前執行的收盤後工作,處理的是前一天(當天的資料還不存在);13:30 之後處理當天。GitHub 排程可能拖到隔天早上甚至中午才執行,不能把「今天」當處理日。 */
export const AFTER_CLOSE_CUTOFF_MIN = 13 * 60 + 30;
export const afterCloseDate = (p: { date: string; minutesOfDay: number }): string => (p.minutesOfDay < AFTER_CLOSE_CUTOFF_MIN ? previousDate(p.date) : p.date);

/** 台北時間幾點以前,當天的收盤後資料可能還沒公布完 */
export const FINAL_EARLIEST_MIN = 17 * 60 + 30;
/**
 * 標成「今天最後一次機會」的排程,是否真的是最後一次。
 * 前一晚的排程可能延遲到隔天下午才執行,這時處理日期已經變成「今天」,但今天的資料根本還沒公布,
 * 不能因此寄失敗通知,更不能把今天判定成休市(2026-12-01 實際發生過,整天資料漏掉)。
 */
export const isRealFinal = (date: string, p: { date: string; minutesOfDay: number }): boolean => !(p.date === date && p.minutesOfDay < FINAL_EARLIEST_MIN);

/** 工作紀錄訊息開頭的「[處理日期]」標記 */
export const JOB_TAG = /^\[(\d{4}-\d{2}-\d{2})\]\s*/;
export const tagJobMessage = (date: string, message: string): string => `[${date}] ${message}`;

/**
 * 這筆成功紀錄是否代表「date 這一天的資料已經處理過」:
 * - 有 [日期] 標記的:標記必須等於 date;
 * - 沒有標記的(本機 worker 寫的舊格式):以紀錄時間落在 date 這天的台北時間範圍內為準;
 * - needle 有值時,訊息還必須包含它(例如熱力圖要「法人已含」才算完成)。
 */
export function recordCoversDate(record: { message: string | null; finishedAt: string }, date: string, needle?: string): boolean {
  const msg = record.message ?? '';
  const m = JOB_TAG.exec(msg);
  let sameDay: boolean;
  if (m) {
    sameDay = m[1] === date;
  } else {
    const start = new Date(`${date}T00:00:00+08:00`).getTime();
    const t = new Date(record.finishedAt).getTime();
    sameDay = t >= start && t < start + 86_400_000;
  }
  return sameDay && (!needle || msg.includes(needle));
}
