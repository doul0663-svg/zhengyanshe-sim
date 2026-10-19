import { fetchQuotes } from './mis-client';
import { db } from './db';
import { taipeiParts } from '@zys/shared';

/** 初始化:建立進行中的賽季與一批起始股票。可重複執行。 */
const STARTER: { code: string; market: 'tse' | 'otc' }[] = [
  '2330', '2317', '2454', '2412', '2882', '2881', '2303', '2308', '1301', '2002', '2603', '2891', '0050', '0056',
].map((code) => ({ code, market: 'tse' as const }));

async function main() {
  const { data: active } = await db.from('seasons').select('id').eq('is_active', true).maybeSingle();
  if (!active) {
    const today = taipeiParts().date;
    const end = new Date(Date.now() + 90 * 86400_000).toISOString().slice(0, 10);
    const { error } = await db
      .from('seasons')
      .insert({ name: '測試賽季', start_date: today, end_date: end, initial_cash: 100_000_000, is_active: true });
    if (error) throw error;
    console.log(`已建立賽季「測試賽季」${today} ~ ${end}`);
  } else {
    console.log('已有進行中的賽季,略過');
  }

  const quotes = await fetchQuotes(STARTER);
  const rows = quotes.map((q) => ({
    code: q.code,
    name: q.name,
    market: q.market,
    is_etf: q.code.startsWith('00'),
    is_active: true,
  }));
  const { error } = await db.from('stocks').upsert(rows);
  if (error) throw error;
  console.log(`已寫入 ${rows.length} 檔股票:${rows.map((r) => `${r.code}${r.name}`).join('、')}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
