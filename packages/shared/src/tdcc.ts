/**
 * 集保戶股權分散表(臺灣集中保管結算所開放資料 id=1-5,每週五公布當週資料)。
 * 持股分級:1=1–999 股 … 15=1,000,001 股以上(1,000 張以上)、16=差異數調整、17=合計。
 * 這裡只留要看的四個數字:千張大戶、四百張以上大戶、十張以下散戶的持股比例,與總持有人數。
 */
export interface HolderWeek {
  code: string;
  date: string;
  /** 持股 1,000 張以上(分級 15)占集保庫存比例 % */
  big1000: number;
  /** 持股 400 張以上(分級 12–15)占比 % */
  big400: number;
  /** 持股 10 張以下(分級 1–3,10,000 股以下)占比 % */
  retail: number;
  /** 持有人數合計(分級 17) */
  holders: number;
}

export const HOLDER_NOTE =
  '來源:集保結算所股權分散表(每週五公布)。千張大戶 = 持股 1,000 張以上;散戶 = 持股 10 張以下。比例是占集保庫存股數,持有人可能是自然人、法人或券商,不能等同於特定「主力」。';

/** 解析股權分散表 CSV(含標題列)。每檔回傳一筆;缺少合計列的略過。 */
export function parseTdccCsv(text: string): HolderWeek[] {
  const acc = new Map<string, { date: string; pct: number[]; holders: number | null }>();
  for (const line of text.replace(/^﻿/, '').split(/\r?\n/)) {
    const p = line.split(',');
    if (p.length < 6) continue;
    const d = p[0]!.trim();
    if (!/^\d{8}$/.test(d)) continue;
    const code = p[1]!.trim();
    const level = Number(p[2]);
    if (!code || !(level >= 1 && level <= 17)) continue;
    const e = acc.get(code) ?? acc.set(code, { date: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, pct: new Array(18).fill(0), holders: null }).get(code)!;
    e.pct[level] = Number(p[5]) || 0;
    if (level === 17) e.holders = Number(p[3]) || 0;
  }
  const out: HolderWeek[] = [];
  for (const [code, e] of acc) {
    if (e.holders === null || e.holders === 0) continue;
    const r2 = (n: number) => Math.round(n * 100) / 100;
    out.push({
      code,
      date: e.date,
      big1000: r2(e.pct[15]!),
      big400: r2(e.pct[12]! + e.pct[13]! + e.pct[14]! + e.pct[15]!),
      retail: r2(e.pct[1]! + e.pct[2]! + e.pct[3]!),
      holders: e.holders,
    });
  }
  return out;
}
