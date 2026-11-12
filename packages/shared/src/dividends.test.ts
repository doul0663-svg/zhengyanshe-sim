import { describe, expect, it } from 'vitest';
import { parseTpexExNotice, parseTwseDividends, parseTwseExNotice, rocDateToIso } from './dividends';

describe('rocDateToIso', () => {
  it('民國日期轉西元', () => {
    expect(rocDateToIso('1151110')).toBe('2026-11-10');
    expect(rocDateToIso('990105')).toBe('2010-01-05');
  });
  it('空白或格式不對回傳 null', () => {
    expect(rocDateToIso('')).toBeNull();
    expect(rocDateToIso('abc')).toBeNull();
    expect(rocDateToIso('1151340')).toBeNull();
  });
});

describe('parseTwseDividends', () => {
  const row = {
    公司代號: '2330',
    股利年度: '115',
    '股利所屬年(季)度': '第3季',
    期別: '1',
    '決議（擬議）進度': '董事會決議',
    '董事會（擬議）股利分派日': '1151110',
    股東會日期: '',
    '股東配發-盈餘分配之現金股利(元/股)': '9.00000000',
    '股東配發-法定盈餘公積發放之現金(元/股)': '0.0',
    '股東配發-資本公積發放之現金(元/股)': '1.5',
    '股東配發-盈餘轉增資配股(元/股)': '0.0',
    '股東配發-法定盈餘公積轉增資配股(元/股)': '',
    '股東配發-資本公積轉增資配股(元/股)': '0.0',
  };
  it('現金股利為各來源加總、日期轉西元', () => {
    const [r] = parseTwseDividends([row]);
    expect(r).toMatchObject({ code: '2330', dividendYear: '115', period: '第3季', term: '1', status: '董事會決議', boardDate: '2026-11-10', agmDate: null, cash: 10.5, stock: 0 });
  });
  it('相同鍵只留一筆,缺代號或年度的略過', () => {
    expect(parseTwseDividends([row, row, { ...row, 公司代號: '' }, { ...row, 股利年度: '' }])).toHaveLength(1);
  });
  it('不是陣列回傳空陣列', () => {
    expect(parseTwseDividends(null)).toEqual([]);
  });
});

describe('除權息預告', () => {
  it('證交所:息／權／權息對應成中文', () => {
    const r = parseTwseExNotice([
      { Date: '1151113', Code: '2330', Exdividend: '息', CashDividend: '6.000000', StockDividendRatio: '' },
      { Date: '1151114', Code: '1101', Exdividend: '權息', CashDividend: '1', StockDividendRatio: '0.5' },
    ]);
    expect(r[0]).toEqual({ code: '2330', exDate: '2026-11-13', kind: '除息', cash: 6, stockRatio: null });
    expect(r[1]).toMatchObject({ kind: '除權息', stockRatio: 0.5 });
  });
  it('櫃買:欄位名稱不同', () => {
    const r = parseTpexExNotice([{ ExRrightsExDividendDate: '1151103', SecuritiesCompanyCode: '3680', ExRrightsExDividend: '除息', CashDividend: '9.91', StockDividendRatio: '0.0' }]);
    expect(r[0]).toEqual({ code: '3680', exDate: '2026-11-03', kind: '除息', cash: 9.91, stockRatio: 0 });
  });
  it('日期不對的略過', () => {
    expect(parseTwseExNotice([{ Date: '', Code: '2330', Exdividend: '息' }])).toEqual([]);
  });
});
