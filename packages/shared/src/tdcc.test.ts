import { describe, expect, it } from 'vitest';
import { parseTdccCsv } from './tdcc';

const rows = (code: string, pcts: number[], holders: number) => [
  ...pcts.map((p, i) => `20261022,${code},${i + 1},${i === 16 ? holders : 10},${1000 + i},${p.toFixed(2)}`),
];

describe('parseTdccCsv', () => {
  it('算出千張大戶、400 張大戶、散戶與人數', () => {
    // 17 個分級:1–3 合計 6%,12–15 合計 70%(15 = 50%),其餘補到 100
    const pct = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 5, 5, 10, 50, 0, 100];
    const text = '資料日期,證券代號,持股分級,人數,股數,占集保庫存數比例%\n' + rows('2330  ', pct, 2_000_000).join('\n');
    const [w] = parseTdccCsv(text);
    expect(w).toMatchObject({ code: '2330', date: '2026-10-22', big1000: 50, big400: 70, retail: 6, holders: 2_000_000 });
  });
  it('沒有合計列或沒有持有人的略過', () => {
    expect(parseTdccCsv('20261022,000218,15,1,422278902,100.00')).toEqual([]);
    expect(parseTdccCsv('')).toEqual([]);
  });
});
