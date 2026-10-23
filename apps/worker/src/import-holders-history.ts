/**
 * 一次性補歷史:從「神秘金字塔」(norway.twsthr.info,第三方網站,原始資料為集保)讀核心股最近幾週的千張大戶、400 張大戶與持有人數,
 * 補進 holders_weekly(只補還沒有的日期,不覆蓋集保官方資料)。
 * 用法:npm run import-holders-history [週數,預設 8] [--dry 只解析不寫入]
 * 禮貌原則:只抓核心股、每頁間隔 4 秒、只做這一次;之後每週由集保官方資料自己累積。
 */
import { db } from './db';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const num = (s: string) => Number(s.replace(/,/g, ''));

export interface SiteWeek {
  date: string;
  holders: number;
  big400: number;
  big1000: number;
}

/** 解析個股頁表格:資料日期、集保總張數、總股東人數、平均張數、>400 張持有張數、>400 張持有%、…、>1000 張持有%、收盤價 */
export function parseSiteHolders(html: string, weeks: number): SiteWeek[] {
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ');
  const re = /(20\d{6}) ([\d,]+) ([\d,]+) ([\d.]+) ([\d,]+) ([\d.]+) ([\d,]+) ([\d,]+) ([\d,]+) ([\d,]+) ([\d,]+) ([\d.]+) ([\d.]+)/g;
  const out: SiteWeek[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) && out.length < weeks) {
    out.push({ date: `${m[1]!.slice(0, 4)}-${m[1]!.slice(4, 6)}-${m[1]!.slice(6, 8)}`, holders: num(m[3]!), big400: Number(m[6]), big1000: Number(m[12]) });
  }
  return out;
}

/** 補指定股票的歷史:每頁間隔 gapMs,只補還沒有的週別。回傳寫入筆數。 */
export async function importHoldersHistory(codes: string[], weeks: number, gapMs: number): Promise<number> {
  let rows = 0;
  for (const code of codes) {
    const res = await fetch(`https://norway.twsthr.info/StockHolders.aspx?stock=${code}`, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; zhengyanshe-edu/1.0; slow import)' }, signal: AbortSignal.timeout(45_000) });
    if (res.ok) {
      const list = parseSiteHolders(await res.text(), weeks);
      const { data: have } = await db.from('holders_weekly').select('data_date').eq('code', code);
      const exist = new Set((have ?? []).map((r) => r.data_date as string));
      const add = list.filter((w) => !exist.has(w.date)).map((w) => ({ code, data_date: w.date, big1000: w.big1000, big400: w.big400, retail: null, holders: w.holders }));
      if (add.length) {
        const { error } = await db.from('holders_weekly').upsert(add, { onConflict: 'code,data_date' });
        if (error) throw new Error(`holders_weekly 寫入失敗: ${error.message}`);
        rows += add.length;
      }
    }
    await sleep(gapMs);
  }
  return rows;
}

async function main() {
  const weeks = Number(process.argv.find((a) => /^\d+$/.test(a)) ?? 8);
  const dry = process.argv.includes('--dry');
  const core = (JSON.parse(readFileSync(join(process.cwd(), 'data', 'core-stocks.json'), 'utf8')) as { codes: string[] }).codes.filter((c) => !['0050', '0056'].includes(c));
  const only = process.argv.filter((a) => /^\d{4}$/.test(a));
  const codes = only.length ? only : core;
  let rows = 0;
  for (const code of codes) {
    const res = await fetch(`https://norway.twsthr.info/StockHolders.aspx?stock=${code}`, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; zhengyanshe-edu/1.0; one-time import)' }, signal: AbortSignal.timeout(45_000) });
    if (!res.ok) {
      console.log(code, 'HTTP', res.status);
      await sleep(4000);
      continue;
    }
    const list = parseSiteHolders(await res.text(), weeks);
    if (dry) console.log(code, JSON.stringify(list.slice(0, 3)));
    else if (list.length) {
      const { data: have } = await db.from('holders_weekly').select('data_date').eq('code', code);
      const exist = new Set((have ?? []).map((r) => r.data_date as string));
      const add = list.filter((w) => !exist.has(w.date)).map((w) => ({ code, data_date: w.date, big1000: w.big1000, big400: w.big400, retail: null, holders: w.holders }));
      if (add.length) {
        const { error } = await db.from('holders_weekly').upsert(add, { onConflict: 'code,data_date' });
        if (error) throw new Error(`holders_weekly 寫入失敗: ${error.message}`);
        rows += add.length;
      }
      console.log(code, `補 ${add.length} 週`);
    }
    await sleep(4000);
  }
  console.log(`完成,共補 ${rows} 筆`);
}
if (process.argv[1]?.includes('import-holders-history')) void main();
