import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { validateProfile, type CompanyProfile } from '@zys/shared';
import { db } from './db';

/**
 * 把 data/company-profiles/*.json 的公司概況草稿載入資料庫(狀態一律為 draft,需幹部審核才會顯示)。
 * - 先用 shared 的 validateProfile 檢查:缺來源、缺護城河項目、含買賣用語的草稿會被擋下並列出原因。
 * - 已經核准(approved)的不會被覆蓋;加 --overwrite 才會覆蓋並退回草稿。
 * 用法:npm run load-profiles -w @zys/worker [-- --dry] [-- --overwrite]
 */
const dry = process.argv.includes('--dry');
const overwrite = process.argv.includes('--overwrite');
const dir = join(process.cwd(), 'data', 'company-profiles');
const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();

const { data: stocks } = await db.from('stocks').select('code');
const known = new Set((stocks ?? []).map((s) => s.code as string));
const { data: existing } = await db.from('company_profiles').select('code, status');
const state = new Map((existing ?? []).map((r) => [r.code as string, r.status as string]));

let ok = 0;
let bad = 0;
let skipped = 0;
for (const f of files) {
  const p = JSON.parse(readFileSync(join(dir, f), 'utf8')) as CompanyProfile;
  const errs = validateProfile(p);
  if (!known.has(p.code)) errs.push(`股票清單裡沒有 ${p.code}`);
  if (errs.length > 0) {
    bad++;
    console.log(`❌ ${f}:\n   - ${errs.join('\n   - ')}`);
    continue;
  }
  if (state.get(p.code) === 'approved' && !overwrite) {
    skipped++;
    console.log(`⏭  ${f}:已核准,略過(要覆蓋請加 --overwrite)`);
    continue;
  }
  if (!dry) {
    const { error } = await db.from('company_profiles').upsert({
      code: p.code,
      group_name: p.group_name,
      parent: p.parent,
      subsidiaries: p.subsidiaries,
      industry_position: p.industry_position,
      core_products: p.core_products,
      competitors: p.competitors,
      moat: p.moat,
      moat_summary: p.moat_summary,
      sources: p.sources,
      status: 'draft',
      drafted_at: new Date().toISOString(),
      reviewed_by: null,
      reviewed_at: null,
    });
    if (error) throw new Error(`${f} 寫入失敗: ${error.message}`);
  }
  ok++;
  console.log(`✅ ${f}`);
}
console.log(`\n${dry ? '(僅檢查,未寫入)' : ''}通過 ${ok}、不合格 ${bad}、略過 ${skipped},共 ${files.length} 份`);
if (bad > 0) process.exitCode = 1;
