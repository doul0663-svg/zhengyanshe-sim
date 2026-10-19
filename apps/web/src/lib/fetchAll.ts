/**
 * Supabase 單次查詢最多只回 1,000 列,超過的會被悄悄截掉。股票超過 1,000 檔後,「載入全部股票」必須分頁。
 * build(from, to) 要回傳 .range(from, to) 之後的查詢,並且要有固定的 .order(...)。
 */
export async function fetchAllRows<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error?: { message: string } | null }>, pageSize = 1000): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await build(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    const rows = data ?? [];
    out.push(...rows);
    if (rows.length < pageSize) return out;
  }
}
