/**
 * 把 data/profiles/*.json 的公司簡介與上市櫃轉投資寫進資料庫(呼叫 import_company_profile / import_subsidiaries)。
 * 子公司名稱必須與證交所/櫃買公布的公司全名逐字相同,否則整檔拒絕匯入。
 * 用法:npm run import-profiles [代號...]
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { db } from './db';
import { selectAll } from './db-util';

interface Sub {
  sub_name: string;
  sub_stock_id: string;
  stake: number | null;
  consolidated: boolean;
  business: string | null;
  relation: '子公司' | '關聯企業';
}
interface ProfileFile {
  stock_id: string;
  source_year: number;
  products: string;
  position: string;
  sources: string[];
  subsidiaries: Sub[];
}

async function main() {
  const only = new Set(process.argv.slice(2));
  const dir = join(process.cwd(), 'data', 'profiles');
  const files = readdirSync(dir).filter((f) => f.endsWith('.json') && (only.size === 0 || only.has(f.replace('.json', ''))));
  const basic = await selectAll<{ stock_id: string; name: string }>((f, t) => db.from('company_basic').select('stock_id, name').order('stock_id').range(f, t));
  const byId = new Map(basic.map((b) => [b.stock_id, b.name]));
  let ok = 0;
  for (const f of files) {
    const p = JSON.parse(readFileSync(join(dir, f), 'utf8')) as ProfileFile;
    const bad = p.subsidiaries.filter((s) => byId.get(s.sub_stock_id) !== s.sub_name);
    if (bad.length) {
      console.log(`✗ ${p.stock_id} 拒絕匯入:名稱與官方名單不符 ${bad.map((b) => `${b.sub_stock_id}「${b.sub_name}」`).join('、')}`);
      continue;
    }
    const r1 = await db.rpc('import_company_profile', { p: { stock_id: p.stock_id, source_year: p.source_year, group_name: null, products: p.products, position: p.position, competitors: [], moat: {}, sources: p.sources } });
    if (r1.error) {
      console.log(`✗ ${p.stock_id} 簡介匯入失敗:${r1.error.message}`);
      continue;
    }
    const r2 = await db.rpc('import_subsidiaries', { p_parent: p.stock_id, p_year: p.source_year, p: p.subsidiaries });
    if (r2.error) {
      console.log(`✗ ${p.stock_id} 轉投資匯入失敗:${r2.error.message}`);
      continue;
    }
    ok++;
    console.log(`✓ ${p.stock_id} 簡介 + ${p.subsidiaries.length} 筆上市櫃轉投資`);
  }
  console.log(`完成 ${ok}/${files.length}`);
}
void main();
