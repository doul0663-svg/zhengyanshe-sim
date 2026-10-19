/**
 * 以固定的併發數執行一批非同步工作(例如同時重算 10 檔股票)。單一項目失敗不會中斷其他項目,
 * 失敗的項目與原因會一併回傳,由呼叫端決定要不要視為錯誤。
 */
export async function mapPool<T, R>(items: T[], concurrency: number, fn: (item: T, index: number) => Promise<R>): Promise<{ results: (R | undefined)[]; errors: { item: T; message: string }[] }> {
  const results: (R | undefined)[] = new Array(items.length);
  const errors: { item: T; message: string }[] = [];
  let next = 0;
  const worker = async () => {
    for (;;) {
      const i = next++;
      if (i >= items.length) return;
      try {
        results[i] = await fn(items[i]!, i);
      } catch (e) {
        errors.push({ item: items[i]!, message: e instanceof Error ? e.message : String(e) });
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, items.length)) }, worker));
  return { results, errors };
}
