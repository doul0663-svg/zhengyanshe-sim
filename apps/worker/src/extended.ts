import { computeMany } from './compute';
import { db } from './db';
import { selectAll } from './db-util';
import { coreCodes } from './universe';

/**
 * 擴充層(核心名單以外的上市股)每晚一次的批次計算:對每一檔重算指標、訊號、目標價,平行處理(併發 10)。
 * 核心股每次資料到齊就即時重算;擴充層上千檔,逐檔即時重算太慢,所以集中在當天資料都到齊之後(融資券公布後)算一次。
 * 回傳 ready=false 代表當天的日 K 還沒進資料庫(日 K 工作還沒完成),稍後再試。
 *
 * 容量控制:擴充層的訊號只保留最近 3 天(畫面只讀最新一天;每天上千列的訊號累積 90 天會佔掉上百 MB),
 * 指標每天只寫最近 10 列(舊的不會變)。
 */
const SIGNAL_KEEP_DAYS = 3;
const MIN_BARS_FOR_READY = 500; // 當天至少要有這麼多檔的日 K,才算日 K 已經進來

export async function runExtendedCompute(date: string): Promise<{ ready: boolean; computed: number; failed: number }> {
  const { count } = await db.from('daily_bars').select('*', { count: 'exact', head: true }).eq('date', date);
  if ((count ?? 0) < MIN_BARS_FOR_READY) return { ready: false, computed: 0, failed: 0 };

  const core = coreCodes();
  const active = await selectAll<{ code: string }>((a, b) => db.from('stocks').select('code').eq('is_active', true).order('code').range(a, b));
  const extended = active.map((s) => s.code).filter((c) => !core.has(c));
  if (extended.length === 0) return { ready: true, computed: 0, failed: 0 };

  const { done, failed } = await computeMany(extended, 10, { recentRows: 10 });

  // 清掉擴充層過舊的訊號(核心股的 90 天保留由 retention 處理)
  const cutoff = new Date(new Date(`${date}T00:00:00Z`).getTime() - SIGNAL_KEEP_DAYS * 86_400_000).toISOString().slice(0, 10);
  const { error } = await db.from('signals_daily').delete().lt('date', cutoff).not('code', 'in', `(${[...core].join(',')})`);
  if (error) throw new Error(`清理擴充層舊訊號失敗: ${error.message}`);

  if (failed.length > 0) throw new Error(`${failed.length} 檔重算失敗:${failed.slice(0, 3).map((f) => `${f.code} ${f.message}`).join(';')}(成功 ${done} 檔)`);
  return { ready: true, computed: done, failed: 0 };
}
