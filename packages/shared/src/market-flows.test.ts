import { describe, expect, it } from 'vitest';
import { parseBfi82u } from './market-flows';

const sample = {
  stat: 'OK',
  date: '20261022',
  data: [
    ['自營商(自行買賣)', '7,229,694,959', '10,945,959,717', '-3,716,264,758'],
    ['自營商(避險)', '34,944,625,822', '58,605,725,671', '-23,661,099,849'],
    ['投信', '25,263,632,690', '15,771,432,172', '9,492,200,518'],
    ['外資及陸資(不含外資自營商)', '304,133,658,440', '385,715,759,892', '-81,582,101,452'],
    ['外資自營商', '0', '0', '0'],
    ['合計', '371,571,611,911', '471,038,877,452', '-99,467,265,541'],
  ],
};

describe('parseBfi82u', () => {
  it('六類單位各一列,金額轉成數字', () => {
    const r = parseBfi82u(sample);
    expect(r.date).toBe('2026-10-22');
    expect(r.rows.map((x) => x.investor)).toEqual(['dealer_self', 'dealer_hedge', 'trust', 'foreign', 'foreign_dealer', 'total']);
    expect(r.rows.find((x) => x.investor === 'foreign')).toEqual({ investor: 'foreign', buy: 304133658440, sell: 385715759892, net: -81582101452 });
  });
  it('全形括號也能對上', () => {
    const r = parseBfi82u({ ...sample, data: [['外資及陸資（不含外資自營商）', '1', '2', '-1']] });
    expect(r.rows[0]?.investor).toBe('foreign');
  });
  it('查無資料(休市或尚未公布)回傳空結果', () => {
    expect(parseBfi82u({ stat: '很抱歉，沒有符合條件的資料!' })).toEqual({ date: null, rows: [] });
    expect(parseBfi82u(null)).toEqual({ date: null, rows: [] });
  });
});
