import { unstable_cache } from 'next/cache';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/**
 * 共用行情資料的快取端點(給瀏覽器端的 cachedFrom 用)。
 * - 只允許讀取「全體共用、非個人」的行情表(白名單),且只能 SELECT。
 * - 需要登入(和原本直連資料庫一樣,未登入看不到)。
 * - 用 unstable_cache 在伺服器端快取:不管多少人同時看,每個查詢每 CACHE_SECONDS 秒才真的打一次 Supabase,
 *   大幅降低資料庫流量;所有人共用同一份(不以使用者區分,因為資料對每個人都一樣)。
 */

// 可讀取的行情表(都是官方公開資料,登入者本來就能讀;不含 profiles、feedback、watchlist、ai_* 等)
const TABLES = new Set([
  'daily_bars', 'indicators_daily', 'signals_daily', 'chips_daily', 'valuation_daily',
  'monthly_revenue', 'eps_quarterly', 'company_basic', 'company_profile', 'company_subsidiaries',
  'commodity_daily', 'market_flows', 'market_heatmap', 'holders_weekly', 'index_daily',
  'futures_daily', 'futures_institutional', 'options_pcr', 'macro_series', 'macro_events',
  'treasury_yields', 'daytrade_daily', 'sbl_daily', 'us_index_daily', 'stocks',
]);
const COL = /^[a-z_][a-z0-9_]*$/;
const SELECT_RE = /^[a-z0-9_*, ]+$/i;
const MAX_LIMIT = 3000;
const CACHE_SECONDS = 120;

const bad = (m: string) => NextResponse.json({ data: null, error: { message: m } }, { status: 400 });

/** 真正打資料庫的部分,會被 unstable_cache 包起來依查詢字串快取 */
async function query(table: string, select: string, filters: [string, string, string][], orders: [string, boolean, boolean | undefined][], limit: number | null, one: boolean) {
  const db = createAdminClient();
  let q = db.from(table).select(select);
  for (const [op, col, val] of filters) {
    if (op === 'eq') q = q.eq(col, val);
    else if (op === 'in') q = q.in(col, val.split(','));
    else if (op === 'gte') q = q.gte(col, val);
    else if (op === 'lte') q = q.lte(col, val);
  }
  for (const [col, asc, nullsFirst] of orders) q = q.order(col, nullsFirst === undefined ? { ascending: asc } : { ascending: asc, nullsFirst });
  if (limit != null) q = q.limit(limit);
  const { data, error } = await q;
  if (error) return { data: null, error: { message: 'db' } };
  return { data: one ? ((data ?? [])[0] ?? null) : (data ?? []), error: null };
}

export async function GET(request: Request) {
  // 登入檢查(沿用使用者 cookie);資料本身對每個人都一樣,所以快取不分使用者
  const { data: auth } = await (await createClient()).auth.getUser();
  if (!auth.user) return NextResponse.json({ data: null, error: { message: 'unauthorized' } }, { status: 401 });

  const url = new URL(request.url);
  const table = url.searchParams.get('t') ?? '';
  if (!TABLES.has(table)) return bad('table');

  const select = url.searchParams.get('s') ?? '*';
  if (!SELECT_RE.test(select)) return bad('select');

  const filters: [string, string, string][] = [];
  for (const raw of url.searchParams.getAll('f')) {
    const i = raw.indexOf(':');
    const j = raw.indexOf(':', i + 1);
    if (i < 0 || j < 0) return bad('filter');
    const op = raw.slice(0, i);
    const col = raw.slice(i + 1, j);
    const val = raw.slice(j + 1);
    if (!['eq', 'in', 'gte', 'lte'].includes(op) || !COL.test(col) || val.length > 400) return bad('filter');
    filters.push([op, col, val]);
  }

  const orders: [string, boolean, boolean | undefined][] = [];
  for (const raw of url.searchParams.getAll('o')) {
    const [col, dir, nulls] = raw.split(':');
    if (!col || !COL.test(col)) return bad('order');
    orders.push([col, dir !== 'd', nulls === 'f' ? true : nulls === 'l' ? false : undefined]);
  }

  const limRaw = url.searchParams.get('l');
  const limit = limRaw == null ? null : Math.min(MAX_LIMIT, Math.max(1, Number(limRaw) || 1));
  const one = url.searchParams.get('one') === '1';

  const key = url.search; // 整段查詢字串當快取鍵;相同查詢全站共用
  const cached = unstable_cache(() => query(table, select, filters, orders, limit, one), ['md', key], { revalidate: CACHE_SECONDS, tags: ['md'] });
  const result = await cached();

  return NextResponse.json(result, {
    // 使用者瀏覽器短暫快取(各自),重複瀏覽更快;不跨使用者共用,避免登入狀態混到
    headers: { 'Cache-Control': 'private, max-age=30' },
  });
}
