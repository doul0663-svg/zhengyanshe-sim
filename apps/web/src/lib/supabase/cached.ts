'use client';

/**
 * 「共用行情」的快取讀取:把原本每個使用者瀏覽器各自直連 Supabase 的查詢,
 * 改成經過 /api/md 這個端點,由伺服器端每隔一小段時間才真的打一次資料庫,
 * 所有人共用同一份結果(資料每天收盤後才更新,所以可以安全快取)。
 *
 * 用法和 supabase 幾乎一樣,只要把 `supabase.from('表')` 換成 `cachedFrom('表')`:
 *   const { data, error } = await cachedFrom('daily_bars').select('*').eq('code', code).order('date', { ascending: false }).limit(260);
 * 支援 select / eq / in / gte / lte / order / limit / maybeSingle,回傳 { data, error }。
 * 只用在「全體共用、不含個人資料」的行情表;個人資料(自選股等)仍直連 supabase。
 */

type Order = { col: string; ascending: boolean; nullsFirst?: boolean };
type Filter = { op: 'eq' | 'in' | 'gte' | 'lte'; col: string; val: string };
// 與未指定型別的 supabase 一樣,回傳的列視為 any(交由各 hook 自行轉型)
/* eslint-disable @typescript-eslint/no-explicit-any */
type Result<D = any[]> = { data: D; error: { message: string } | null };

class Query<D = any[]> implements PromiseLike<Result<D>> {
  private _select = '*';
  private _filters: Filter[] = [];
  private _order: Order[] = [];
  private _limit?: number;
  private _single = false;
  constructor(private table: string) {}

  select(cols = '*') {
    this._select = cols;
    return this;
  }
  eq(col: string, val: string | number) {
    this._filters.push({ op: 'eq', col, val: String(val) });
    return this;
  }
  in(col: string, vals: readonly (string | number)[]) {
    this._filters.push({ op: 'in', col, val: vals.join(',') });
    return this;
  }
  gte(col: string, val: string | number) {
    this._filters.push({ op: 'gte', col, val: String(val) });
    return this;
  }
  lte(col: string, val: string | number) {
    this._filters.push({ op: 'lte', col, val: String(val) });
    return this;
  }
  order(col: string, opts?: { ascending?: boolean; nullsFirst?: boolean }) {
    this._order.push({ col, ascending: opts?.ascending ?? true, nullsFirst: opts?.nullsFirst });
    return this;
  }
  limit(n: number) {
    this._limit = n;
    return this;
  }
  maybeSingle() {
    this._single = true;
    return this as unknown as Query<any>;
  }

  private url() {
    const p = new URLSearchParams();
    p.set('t', this.table);
    if (this._select !== '*') p.set('s', this._select);
    for (const f of this._filters) p.append('f', `${f.op}:${f.col}:${f.val}`);
    for (const o of this._order) p.append('o', `${o.col}:${o.ascending ? 'a' : 'd'}${o.nullsFirst === false ? ':l' : o.nullsFirst === true ? ':f' : ''}`);
    if (this._limit != null) p.set('l', String(this._limit));
    if (this._single) p.set('one', '1');
    return `/api/md?${p.toString()}`;
  }

  async run(): Promise<Result<D>> {
    try {
      const res = await fetch(this.url());
      if (!res.ok) return { data: null, error: { message: `md ${res.status}` } } as Result<D>;
      const j = (await res.json()) as Result<D>;
      return j;
    } catch (e) {
      return { data: null, error: { message: e instanceof Error ? e.message : 'network' } } as Result<D>;
    }
  }

  // 與標準 Promise 相同的 then 簽名(Awaited 才能正確推導);解析出的 data 為 any,與未指定型別的 supabase 查詢一致
  then<R1 = Result<D>, R2 = never>(
    onfulfilled?: ((value: Result<D>) => R1 | PromiseLike<R1>) | undefined | null,
    onrejected?: ((reason: unknown) => R2 | PromiseLike<R2>) | undefined | null,
  ): PromiseLike<R1 | R2> {
    return this.run().then(onfulfilled, onrejected);
  }
}

export function cachedFrom(table: string) {
  return new Query(table);
}
