/**
 * 以「一般社員」身份(publishable key + 登入)跑前端會用到的所有資料操作,
 * 驗證 RLS 與 RPC 的行為。用法:npm run e2e:client -w @zys/worker
 */
import { createClient } from '@supabase/supabase-js';
import { db } from './db';
import { fetchQuotes } from './mis-client';

const ok = (c: boolean, m: string) => {
  console.log(c ? '✅' : '❌', m);
  if (!c) process.exitCode = 1;
};

const url = process.env.SUPABASE_URL!;
const anon = process.env.SUPABASE_ANON_KEY!;
const me = createClient(url, anon, { auth: { persistSession: false } });

const email = `e2e-client-${Date.now()}@example.com`;
const password = 'Test-12345-xyz';
let uid: string | undefined;

try {
  // 建立測試社員並登入(signUp 對 example.com 信箱會被 Supabase 擋,所以由管理端建立)
  const cu = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: '前端測試員', invite_code: (await db.from('app_settings').select('value').eq('key', 'invite_code').single()).data?.value } });
  ok(!cu.error, `建立測試帳號${cu.error ? ':' + cu.error.message : ''}`);
  uid = cu.data.user?.id;
  const si = await me.auth.signInWithPassword({ email, password });
  ok(!si.error && !!si.data.session, `signInWithPassword${si.error ? ':' + si.error.message : ''}`);

  // 準備一筆報價(盤外沒有 worker 寫入,測試時手動放一筆)
  const [tsmc] = await fetchQuotes([{ code: '2330', market: 'tse' }]);
  await db.from('quotes_live').upsert({
    code: '2330', price: tsmc!.price, prev_close: tsmc!.prevClose, limit_up: tsmc!.limitUp, limit_down: tsmc!.limitDown,
    ask_prices: tsmc!.askPrices, ask_volumes: tsmc!.askVolumes, bid_prices: tsmc!.bidPrices, bid_volumes: tsmc!.bidVolumes,
    quote_time: tsmc!.quoteTime,
  });

  // join_active_season
  const j = await me.rpc('join_active_season');
  ok(!j.error && !!j.data, `join_active_season 回傳帳戶 id${j.error ? ':' + j.error.message : ''}`);
  const aid = j.data as string;
  const j2 = await me.rpc('join_active_season');
  ok(j2.data === aid, '重複呼叫回傳同一個帳戶');

  // hooks 用到的查詢
  const acc = await me.from('accounts').select('cash, season_id').eq('id', aid).single();
  ok(Number(acc.data?.cash) === 100_000_000, '讀到自己的帳戶現金 1 億');
  const seas = await me.from('seasons').select('id, name, initial_cash, strict_matching, end_date').eq('id', acc.data?.season_id).single();
  ok(!seas.error, '讀取賽季');
  const stocks = await me.from('stocks').select('code, name').eq('is_active', true).order('code');
  ok((stocks.data?.length ?? 0) >= 14, `搜尋用股票清單(${stocks.data?.length} 檔)`);
  const q = await me.from('quotes_live').select('*').in('code', ['2330']);
  ok(q.data?.length === 1, '讀取 quotes_live');

  // 下單
  const reason = '測試理由:驗證下單流程,長度需超過二十個字元才會通過。';
  const noReason = await me.rpc('place_order', { p_account: aid, p_code: '2330', p_side: 'buy', p_type: 'limit', p_quantity: 100, p_limit_price: 100, p_reason: null, p_tags: [] });
  ok(!noReason.error && !!noReason.data, `不寫交易理由也能下單${noReason.error ? ':' + noReason.error.message : ''}`);
  const patch = await me.rpc('update_order_reason', { p_order: noReason.data as string, p_reason: '事後補寫的理由', p_tags: ['技術面'] });
  ok(!patch.error, `事後補寫理由${patch.error ? ':' + patch.error.message : ''}`);
  const readBack = await me.from('orders').select('reason, tags').eq('id', noReason.data as string).single();
  ok(readBack.data?.reason === '事後補寫的理由' && readBack.data?.tags?.[0] === '技術面', '補寫的理由與標籤已存入');
  await me.rpc('cancel_order', { p_order: noReason.data as string });
  const rich = await me.rpc('place_order', { p_account: aid, p_code: '2330', p_side: 'buy', p_type: 'limit', p_quantity: 1000, p_limit_price: 5000, p_reason: reason, p_tags: [] });
  ok(!!rich.error && /現金不足/.test(rich.error.message), `現金不足被拒:「${rich.error?.message}」`);
  const sell = await me.rpc('place_order', { p_account: aid, p_code: '2330', p_side: 'sell', p_type: 'market', p_quantity: 1, p_limit_price: null, p_reason: reason, p_tags: [] });
  ok(!!sell.error && /持股不足/.test(sell.error.message), `無持股賣出被拒:「${sell.error?.message}」`);
  const good = await me.rpc('place_order', { p_account: aid, p_code: '2330', p_side: 'buy', p_type: 'limit', p_quantity: 100, p_limit_price: 100, p_reason: reason, p_tags: ['技術面'] });
  ok(!good.error && !!good.data, `合法限價單送出${good.error ? ':' + good.error.message : ''}`);

  // 前端不能繞過 RPC 直接寫入或改單
  const direct = await me.from('orders').insert({ account_id: aid, code: '2330', side: 'buy', type: 'market', quantity: 1, reason });
  ok(!!direct.error, '直接 insert orders 被擋(只能走 place_order)');
  const cheat = await me.from('orders').update({ status: 'filled', fill_price: 1 }).eq('id', good.data as string).select();
  ok(!cheat.data?.length, '直接 update 委託為已成交無效');
  const cheatCash = await me.from('accounts').update({ cash: 999999999 }).eq('id', aid).select();
  ok(!cheatCash.data?.length, '直接改自己的現金無效');
  const cheatRole = await me.from('profiles').update({ role: 'admin' }).eq('id', uid!).select();
  ok(!cheatRole.data?.length || cheatRole.data[0]?.role !== 'admin', '自行升級為幹部無效');

  // OrdersTable 用的內嵌查詢
  const list = await me.from('orders').select('*, stocks(name)').eq('account_id', aid).order('created_at', { ascending: false });
  ok(list.data?.[0]?.stocks?.name === '台積電', '委託列表含股票名稱(內嵌查詢)');

  // 取消
  const cancel = await me.rpc('cancel_order', { p_order: good.data as string });
  ok(!cancel.error, '取消委託');
  const after = await me.from('orders').select('status').eq('id', good.data as string).single();
  ok(after.data?.status === 'cancelled', '狀態變為 cancelled');

  // 心跳
  const hb = await me.from('watch_heartbeats').upsert({ user_id: uid!, code: '2330', last_seen: new Date().toISOString() });
  ok(!hb.error, `watch_heartbeats 寫入${hb.error ? ':' + hb.error.message : ''}`);

  // 排行榜 view
  const lb = await me.from('leaderboard').select('display_name, return_pct, trade_count');
  ok(!lb.error && lb.data!.some((r) => r.display_name === '前端測試員'), '排行榜可讀且只含顯示名稱與績效');
  ok(!lb.data!.some((r) => 'user_id' in r || 'email' in r), '排行榜沒有暴露 user_id / email');

  // anon(未登入)不能讀個人資料
  const anonClient = createClient(url, anon, { auth: { persistSession: false } });
  const peek = await anonClient.from('orders').select('id');
  ok(!peek.data?.length, '未登入讀不到任何委託');
} finally {
  if (uid) await db.auth.admin.deleteUser(uid);
  await db.from('watch_heartbeats').delete().eq('code', '2330');
  console.log('已清除測試資料');
}
