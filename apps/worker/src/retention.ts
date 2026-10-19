import { db } from './db';
import { coreCodes } from './universe';

/**
 * 資料保留政策:自動清掉過舊的資料,讓資料庫大小長期穩定、不會慢慢逼近免費額度。
 * 每天收盤後的更新完成時執行一次。保留期限(都比實際用到的長很多):
 *  - signals_daily     90 天:畫面只用最新一天,舊的訊號用不到
 *  - job_runs          90 天:只用來看最近的執行紀錄
 *  - watch_heartbeats   2 天:只用來判斷「現在有誰在看」
 *  - 日 K、指標、籌碼、估值  核心股 3 年;擴充層(上市與上櫃的其他股票)只留約 14 個月(400 天),讓資料庫大小長期穩定
 * 不會清掉:委託、持股、帳戶、資產快照、平倉檢討(社員的交易紀錄一律保留)。
 */
const DAY = 86_400_000;
const iso = (daysAgo: number) => new Date(Date.now() - daysAgo * DAY).toISOString();
const date = (daysAgo: number) => iso(daysAgo).slice(0, 10);

const EXTENDED_TABLES = ['daily_bars', 'indicators_daily', 'chips_daily', 'valuation_daily'] as const;

export async function runRetention(): Promise<Record<string, number>> {
  const jobs: [string, () => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>][] = [
    ['signals_daily', () => db.from('signals_daily').delete().lt('date', date(90)).select('code')],
    ['job_runs', () => db.from('job_runs').delete().lt('started_at', iso(90)).select('id')],
    ['watch_heartbeats', () => db.from('watch_heartbeats').delete().lt('last_seen', iso(2)).select('code')],
    ['daily_bars', () => db.from('daily_bars').delete().lt('date', date(1100)).select('code')],
    ...EXTENDED_TABLES.map((t): [string, () => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>] => [`${t}(擴充層)`, () => db.from(t).delete().not('code', 'in', `(${[...coreCodes()].join(',')})`).lt('date', date(400)).select('code')]),
    ['indicators_daily', () => db.from('indicators_daily').delete().lt('date', date(1100)).select('code')],
    ['chips_daily', () => db.from('chips_daily').delete().lt('date', date(1100)).select('code')],
    ['valuation_daily', () => db.from('valuation_daily').delete().lt('date', date(1100)).select('code')],
  ];
  const removed: Record<string, number> = {};
  for (const [name, run] of jobs) {
    const { data, error } = await run();
    if (error) throw new Error(`清理 ${name} 失敗: ${error.message}`);
    removed[name] = data?.length ?? 0;
  }
  return removed;
}
