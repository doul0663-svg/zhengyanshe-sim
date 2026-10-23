import { describe, expect, it } from 'vitest';
import { parseDayTrading, parseSbl } from './daytrade-sbl';

describe('parseDayTrading', () => {
  it('取明細表的當沖股數與金額', () => {
    const json = {
      stat: 'OK',
      date: '20261022',
      tables: [
        { fields: ['當日沖銷交易總成交股數'], data: [['2,603,256,000']] },
        { fields: ['證券代號', '證券名稱', '註記', '當日沖銷交易成交股數', '當日沖銷交易買進成交金額', '當日沖銷交易賣出成交金額'], data: [['2330', '台積電', '', '1,234,000', '2,000,000', '2,100,000'], ['9999', 'X', '', '0', '0', '0']] },
      ],
    };
    expect(parseDayTrading(json)).toEqual({ date: '2026-10-22', rows: [{ code: '2330', shares: 1234000, buyAmount: 2000000, sellAmount: 2100000 }] });
  });
  it('非 OK 回傳空', () => {
    expect(parseDayTrading({ stat: '很抱歉' })).toEqual({ date: null, rows: [] });
  });
});

describe('parseSbl', () => {
  it('取借券賣出的當日賣出與當日餘額(第二組欄位)', () => {
    const fields = ['代號', '名稱', '前日餘額', '賣出', '買進', '現券', '今日餘額', '次一營業日限額', '前日餘額', '當日賣出', '當日還券', '當日調整', '當日餘額', '次一營業日可限額', '備註'];
    const row = ['2330', '台積電', '6,000', '10,000', '1,000', '0', '15,000', '6,483,092,516', '14,217,514', '277,000', '16,000', '0', '14,478,514', '7,661,440', ' '];
    expect(parseSbl({ stat: 'OK', date: '20261022', fields, data: [row] })).toEqual({ date: '2026-10-22', rows: [{ code: '2330', sell: 277000, balance: 14478514 }] });
  });
});

import { parseMarketMargin } from './daytrade-sbl';
describe('parseMarketMargin', () => {
  it('取今日餘額', () => {
    const json = {
      stat: 'OK',
      date: '20261022',
      tables: [{ fields: ['項目', '買進', '賣出', '現金(券)償還', '前日餘額', '今日餘額'], data: [['融資(交易單位)', '1', '2', '3', '9,632,327', '9,604,402'], ['融券(交易單位)', '1', '2', '3', '192,598', '216,539'], ['融資金額(仟元)', '1', '2', '3', '644,373,624', '633,880,174']] }],
    };
    expect(parseMarketMargin(json)).toEqual({ date: '2026-10-22', marginLots: 9604402, shortLots: 216539, marginAmountK: 633880174 });
    expect(parseMarketMargin({ stat: '很抱歉' })).toBeNull();
  });
});
