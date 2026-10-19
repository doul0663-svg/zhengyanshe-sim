import { computeMany } from './compute';
import { isCore } from './universe';
import { fetchInstitutional, fetchMarginDay, upsertChips, wantedTseCodes } from './chips-data';

/**
 * 收盤後更新當日籌碼。kind = 'institutional'(三大法人,約 16:00 後公布)或 'margin'(融資融券,約 21:30 後公布)。
 * 回傳 ready=false 代表來源還沒公布(稍後重試)。成功後會重算全部股票的訊號,讓籌碼訊號出現在每日訊號裡。
 */
export async function runChipsUpdate(kind: 'institutional' | 'margin', date: string): Promise<{ ready: boolean; updated: number }> {
  const wanted = await wantedTseCodes();
  const inst = kind === 'institutional' ? await fetchInstitutional(date) : null;
  const margin = kind === 'margin' ? await fetchMarginDay(date) : null;
  if (!inst && !margin) return { ready: false, updated: 0 };

  const updated = await upsertChips(date, wanted, inst, margin);
  const { failed } = await computeMany([...wanted].filter(isCore), 4);
  if (failed.length > 0) throw new Error(`${failed.length} 檔重算失敗:${failed.slice(0, 3).map((f) => `${f.code} ${f.message}`).join(';')}`);
  return { ready: true, updated };
}
