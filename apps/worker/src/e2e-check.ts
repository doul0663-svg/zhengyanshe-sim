import { calcFee, calcTax } from '@zys/shared';
import { db } from './db';

const ok = (c: boolean, m: string) => { console.log(c ? '✅' : '❌', m); if (!c) process.exitCode = 1; };

const email = `e2e-${Date.now()}@example.com`;
const { data: u, error: ue } = await db.auth.admin.createUser({ email, password: 'Test-12345-xyz', email_confirm: true, user_metadata: { display_name: 'E2E測試', invite_code: (await db.from('app_settings').select('value').eq('key', 'invite_code').single()).data?.value } });
if (ue) throw ue;
const uid = u.user.id;
try {
  const { data: prof } = await db.from('profiles').select('display_name, role').eq('id', uid).single();
  ok(prof?.display_name === 'E2E測試' && prof?.role === 'member', 'trigger 自動建立 profile(role=member)');

  const { data: season } = await db.from('seasons').select('id, initial_cash').eq('is_active', true).single();
  const { data: acc } = await db.from('accounts').insert({ user_id: uid, season_id: season!.id, cash: season!.initial_cash }).select('id').single();
  const aid = acc!.id;
  const reason = '這是測試用的交易理由,長度超過二十個字元。';

  const mk = async (side: string, qty: number) =>
    (await db.from('orders').insert({ account_id: aid, code: '2330', side, type: 'market', quantity: qty, reason }).select('id').single()).data!.id as string;

  // 買 1000 股 @ 2000
  const b = await mk('buy', 1000);
  const fee1 = calcFee(500, 1000);
  ok((await db.rpc('fill_order', { p_order: b, p_fill_price: 500, p_fee: fee1, p_tax: 0 })).data === 'filled', '買單成交');
  let cash = Number((await db.from('accounts').select('cash').eq('id', aid).single()).data!.cash);
  ok(cash === Number(season!.initial_cash) - 500_000 - fee1, `買進後現金正確(${cash})`);
  // 現金不足的情況:再買 1000 股 @2000 = 200 萬 > 剩餘
  const b2 = await mk('buy', 1000);
  ok((await db.rpc('fill_order', { p_order: b2, p_fill_price: 500, p_fee: fee1, p_tax: 0 })).data === 'rejected', '現金不足 → 拒絕');
  // 重複成交同一張單
  ok((await db.rpc('fill_order', { p_order: b, p_fill_price: 500, p_fee: fee1, p_tax: 0 })).data === 'skip', '已成交的單不會重複成交');
  ok((await db.from('positions').select('quantity').eq('account_id', aid).eq('code', '2330').single()).data?.quantity === 1000, '持股 1000 股');

  // 賣超過持股
  const s0 = await mk('sell', 5000);
  ok((await db.rpc('fill_order', { p_order: s0, p_fill_price: 550, p_fee: 1, p_tax: 0 })).data === 'rejected', '賣超過持股 → 拒絕');

  // 全部賣出 @ 2100
  const s = await mk('sell', 1000);
  const fee2 = calcFee(550, 1000), tax = calcTax('sell', 550, 1000, false);
  ok((await db.rpc('fill_order', { p_order: s, p_fill_price: 550, p_fee: fee2, p_tax: tax })).data === 'filled', '賣單成交');
  cash = Number((await db.from('accounts').select('cash').eq('id', aid).single()).data!.cash);
  const expected = Number(season!.initial_cash) - 500_000 - fee1 + 550_000 - fee2 - tax;
  ok(cash === expected, `賣出後現金正確(${cash} = ${expected})`);
  ok(!(await db.from('positions').select('*').eq('account_id', aid)).data?.length, '持股歸零後刪除');
  const rv = (await db.from('trade_reviews').select('realized_pnl').eq('account_id', aid)).data;
  ok(rv?.length === 1, `平倉自動建立待檢討紀錄(損益 ${rv?.[0]?.realized_pnl})`);
} finally {
  await db.auth.admin.deleteUser(uid); // cascade 清掉 profile / account / orders / positions / reviews
  console.log('已清除測試資料');
}
