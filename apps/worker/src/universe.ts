import { readFileSync } from 'node:fs';
import { join } from 'node:path';

let cached: Set<string> | null = null;

/** 核心股票的代號(data/core-stocks.json)。核心走完整流程,其餘上市股屬於擴充層。 */
export function coreCodes(): Set<string> {
  if (!cached) {
    const j = JSON.parse(readFileSync(join(process.cwd(), 'data', 'core-stocks.json'), 'utf8')) as { codes: string[] };
    if (!Array.isArray(j.codes) || j.codes.length === 0) throw new Error('core-stocks.json 沒有核心股票');
    cached = new Set(j.codes);
  }
  return cached;
}

export const isCore = (code: string) => coreCodes().has(code);
