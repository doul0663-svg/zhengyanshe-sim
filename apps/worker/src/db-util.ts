/**
 * Supabase(PostgREST)單次查詢最多只回 1,000 列,超過的部分會「悄悄被截掉」。
 * 股票超過 1,000 檔後,所有「取得全部啟用股票」的查詢都必須分頁,否則會少掉一部分股票卻沒有任何錯誤訊息。
 * build(from, to) 要回傳 .range(from, to) 之後的查詢,而且查詢要有固定的 .order(...),分頁才不會漏或重複。
 */
export async function selectAll<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>, pageSize = 1000): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await build(from, from + pageSize - 1);
    if (error) throw new Error(`分頁讀取失敗: ${error.message}`);
    const rows = data ?? [];
    out.push(...rows);
    if (rows.length < pageSize) return out;
  }
}
