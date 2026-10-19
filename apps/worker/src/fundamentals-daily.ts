import { computeMany } from './compute';
import { isCore } from './universe';
import { wantedActiveCodes } from './chips-data';
import { fetchTpexValuation } from './tpex-data';
import { fetchRevenueLatest, fetchValuationDay, updateEpsLatest, upsertRevenue, upsertValuation, wantedCodes } from './fundamentals-data';

/**
 * 收盤後更新當日估值(本益比、殖利率、股價淨值比),成功後重算全部股票的訊號與目標價。
 * 回傳 ready=false 代表來源還沒公布(稍後重試)。
 */
export async function runValuationUpdate(date: string): Promise<{ ready: boolean; updated: number }> {
  const wanted = await wantedActiveCodes();
  const tse = await fetchValuationDay(date);
  if (!tse) return { ready: false, updated: 0 };
  // 上櫃:還沒公布或失敗時等下一個時段再試;FINAL=1(當天最後一次機會)才只用上市的
  const otc = await fetchTpexValuation(date).catch(() => null);
  if (!otc && process.env.FINAL !== '1') return { ready: false, updated: 0 };
  const map = new Map([...tse, ...(otc ?? [])]);
  const updated = await upsertValuation(date, wanted, map);
  const { failed } = await computeMany([...wanted].filter(isCore), 4);
  if (failed.length > 0) throw new Error(`${failed.length} 檔重算失敗:${failed.slice(0, 3).map((f) => `${f.code} ${f.message}`).join(';')}`);
  return { ready: true, updated };
}

/** 每月 1–15 日檢查最新月營收與最新一季 EPS(公布時間不固定,重複寫入無妨),並重算訊號。 */
export async function runMonthlyUpdate(): Promise<{ revenue: number; eps: number }> {
  const wanted = await wantedCodes();
  const latest = await fetchRevenueLatest();
  const byMonth = new Map<string, Map<string, (typeof latest extends Map<string, infer V> ? V : never)>>();
  for (const [code, r] of latest) {
    if (!byMonth.has(r.yearMonth)) byMonth.set(r.yearMonth, new Map());
    byMonth.get(r.yearMonth)!.set(code, r);
  }
  let revenue = 0;
  for (const [ym, map] of byMonth) revenue += await upsertRevenue(ym, wanted, map);
  const eps = await updateEpsLatest(wanted);
  const { failed } = await computeMany([...wanted].filter(isCore), 4);
  if (failed.length > 0) throw new Error(`${failed.length} 檔重算失敗:${failed.slice(0, 3).map((f) => `${f.code} ${f.message}`).join(';')}`);
  return { revenue, eps };
}
