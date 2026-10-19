import type { ParsedQuote } from '@zys/shared';
import { db } from './db';
import { fetchQuotes } from './mis-client';
import { coreCodes } from './universe';

const INDEX = { code: 't00', market: 'tse' as const };
const HEARTBEAT_WINDOW_MS = 60_000;

type Target = { code: string; market: 'tse' | 'otc' };

/**
 * 有效股票 = 有未成交委託的股票 ∪ 近 60 秒有人在看的股票 ∪ 加權指數。
 * includeHeld:是否一併納入有持股的股票(持股估值,約每 60 秒一次)。
 */
export async function activeTargets(includeHeld: boolean): Promise<Target[]> {
  const codes = new Set<string>();

  const { data: pending } = await db.from('orders').select('code').eq('status', 'pending');
  pending?.forEach((r) => codes.add(r.code));

  const since = new Date(Date.now() - HEARTBEAT_WINDOW_MS).toISOString();
  const { data: watching } = await db.from('watch_heartbeats').select('code').gte('last_seen', since);
  watching?.forEach((r) => codes.add(r.code));

  if (includeHeld) {
    const { data: held } = await db.from('positions').select('code');
    held?.forEach((r) => codes.add(r.code));
  }

  codes.delete(INDEX.code);
  const list = [...codes];
  const targets: Target[] = [];
  if (list.length > 0) {
    const { data: stocks } = await db.from('stocks').select('code, market').in('code', list);
    stocks?.forEach((s) => targets.push({ code: s.code, market: s.market }));
  }
  return [INDEX, ...targets];
}

/** 抓報價並寫入 quotes_live,回傳最新報價(z 無值時沿用上一筆成交價)。 */
export async function pollQuotes(targets: Target[]): Promise<Map<string, ParsedQuote>> {
  const quotes = await fetchQuotes(targets);
  const result = new Map<string, ParsedQuote>();
  if (quotes.length === 0) return result;

  const { data: prev } = await db
    .from('quotes_live')
    .select('code, price')
    .in('code', quotes.map((q) => q.code));
  const prevPrice = new Map(prev?.map((r) => [r.code, r.price as number | null]));

  const rows = quotes.map((q) => {
    // z 為 "-" 代表此快照無成交:沿用上一筆成交價
    const price = q.price ?? prevPrice.get(q.code) ?? null;
    result.set(q.code, { ...q, price });
    return {
      code: q.code,
      price,
      prev_close: q.prevClose,
      open: q.open,
      high: q.high,
      low: q.low,
      volume: q.volume,
      bid_prices: q.bidPrices,
      bid_volumes: q.bidVolumes,
      ask_prices: q.askPrices,
      ask_volumes: q.askVolumes,
      limit_up: q.limitUp,
      limit_down: q.limitDown,
      quote_time: q.quoteTime,
      updated_at: new Date().toISOString(),
    };
  });

  const { error } = await db.from('quotes_live').upsert(rows);
  if (error) throw new Error(`寫入 quotes_live 失敗: ${error.message}`);
  return result;
}

/**
 * 收盤後的「最終報價」要抓哪些股票:核心股 + 今天被看過的股票 + 有委託的 + 有持股的。
 * 平常只有「近 60 秒有人在看」的股票才會被抓,所以沒人看的股票最後一筆報價會停在盤中;收盤後補抓一次,讓每檔的收盤狀態都有資料。
 * 核心名單讀不到(例如手機上的單檔打包版沒有 data 資料夾)時,只抓今天被看過、有委託、有持股的。
 */
export async function finalTargets(): Promise<Target[]> {
  const codes = new Set<string>();
  try {
    for (const c of coreCodes()) codes.add(c);
  } catch {
    /* 沒有核心名單:只抓下面幾類 */
  }
  const since = new Date(Date.now() - 12 * 3_600_000).toISOString();
  const [watched, pending, held] = await Promise.all([
    db.from('watch_heartbeats').select('code').gte('last_seen', since),
    db.from('orders').select('code').eq('status', 'pending'),
    db.from('positions').select('code'),
  ]);
  for (const r of [...(watched.data ?? []), ...(pending.data ?? []), ...(held.data ?? [])]) codes.add(r.code as string);
  codes.delete(INDEX.code);
  const list = [...codes];
  const targets: Target[] = [INDEX];
  for (let i = 0; i < list.length; i += 150) {
    const { data: stocks } = await db.from('stocks').select('code, market').in('code', list.slice(i, i + 150));
    stocks?.forEach((s) => targets.push({ code: s.code, market: s.market }));
  }
  return targets;
}
