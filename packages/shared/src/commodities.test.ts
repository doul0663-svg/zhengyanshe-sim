import { describe, expect, it } from 'vitest';
import { parseEiaSpotHtml, parseTreasuryCsv } from './commodities';

describe('commodities 解析', () => {
  it('EIA 現貨頁面:一週一列、假日空白、跨年的週', () => {
    const html = `
      <tr><td class='B6'>&nbsp;&nbsp;2025 Dec-29 to Jan- 2</td><td class='B3'>57.10</td><td class='B3'>58.00</td><td class='B3'>58.20</td><td class='B3'></td><td class='B3'>57.21</td></tr>
      <tr><td height='3'></td><td></td></tr>
      <tr><td class='B6'>&nbsp;&nbsp;2026 Jan- 5 to Jan- 9</td><td class='B3'>58.10</td><td class='B3'>56.97</td><td class='B3'>56.01</td><td class='B3'>57.74</td><td class='B3'>58.96</td></tr>`;
    const r = parseEiaSpotHtml(html);
    expect(r).toHaveLength(9);
    expect(r[0]).toEqual({ date: '2025-12-29', close: 57.1 });
    // 週四是元旦,空白略過;週五 1/2
    expect(r.find((x) => x.date === '2025-12-31')?.close).toBe(58.2);
    expect(r.find((x) => x.date === '2026-01-01')).toBeUndefined();
    expect(r.find((x) => x.date === '2026-01-02')?.close).toBe(57.21);
    expect(r.at(-1)).toEqual({ date: '2026-01-09', close: 58.96 });
  });

  it('EIA 格式不對時回傳空陣列', () => {
    expect(parseEiaSpotHtml('<html></html>')).toEqual([]);
  });

  it('財政部殖利率 CSV:日期轉換、欄位對應天期、空白略過', () => {
    const csv = `Date,"1 Mo","1.5 Month","3 Mo","2 Yr","10 Yr","30 Yr"\n10/21/2026,4.09,4.12,4.25,4.81,5.13,\n10/20/2026,4.10,4.13,4.26,4.79,5.12,5.42\n`;
    const r = parseTreasuryCsv(csv);
    expect(r.filter((x) => x.date === '2026-10-21').map((x) => `${x.tenor}=${x.yield}`)).toEqual(['1m=4.09', '3m=4.25', '2y=4.81', '10y=5.13']);
    expect(r.find((x) => x.date === '2026-10-20' && x.tenor === '30y')?.yield).toBe(5.42);
    expect(r.some((x) => x.tenor === '1.5m')).toBe(false);
  });

  it('CSV 空內容', () => {
    expect(parseTreasuryCsv('')).toEqual([]);
  });
});
