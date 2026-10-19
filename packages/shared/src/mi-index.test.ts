import { describe, expect, it } from 'vitest';
import { parseMiIndexDay } from './mi-index';

const FIELDS = ['證券代號', '證券名稱', '成交股數', '成交筆數', '成交金額', '開盤價', '最高價', '最低價', '收盤價', '漲跌(+/-)', '漲跌價差', '最後揭示買價', '最後揭示買量', '最後揭示賣價', '最後揭示賣量', '本益比'];
const row = (code: string, shares: string, o: string, h: string, l: string, c: string) => [code, '名稱', shares, '1', '1', o, h, l, c, '+', '0', '0', '0', '0', '0', '0'];
const json = (data: unknown[][], over: Record<string, unknown> = {}) => ({
  stat: 'OK',
  date: '20261016',
  tables: [
    { title: '價格指數', fields: ['指數'], data: [['x']] },
    { title: '115年10月16日 每日收盤行情(全部(不含權證、牛熊證、可展延牛熊證))', fields: FIELDS, data },
  ],
  ...over,
});

describe('parseMiIndexDay', () => {
  it('解析開高低收與成交量(股 → 張)', () => {
    const r = parseMiIndexDay(json([row('2330', '43,046,982', '2,430.00', '2,445.00', '2,420.00', '2,420.00')]));
    expect(r.date).toBe('2026-10-16');
    expect(r.rows).toEqual([{ code: '2330', bar: { date: '2026-10-16', open: 2430, high: 2445, low: 2420, close: 2420, volume: 43047 } }]);
  });
  it('沒有成交(價格 "--")或收盤價為 0 的證券略過', () => {
    const r = parseMiIndexDay(json([row('1101', '0', '--', '--', '--', '--'), row('1102', '1,000', '10.00', '10.50', '9.90', '0.00'), row('1103', '2,000', '5.00', '5.10', '4.90', '5.00')]));
    expect(r.rows.map((x) => x.code)).toEqual(['1103']);
  });
  it('依欄位名稱找位置:欄位順序改變也不會抓錯', () => {
    const fields = ['證券名稱', '證券代號', '收盤價', '最低價', '最高價', '開盤價', '成交股數'];
    const j = { stat: 'OK', date: '20261016', tables: [{ title: '每日收盤行情', fields, data: [['台積電', '2330', '2,420.00', '2,420.00', '2,445.00', '2,430.00', '43,046,982']] }] };
    expect(parseMiIndexDay(j).rows[0]!.bar).toMatchObject({ open: 2430, high: 2445, low: 2420, close: 2420 });
  });
  it('stat 不是 OK、找不到表格或欄位、日期壞掉都回傳空', () => {
    expect(parseMiIndexDay({ stat: '很抱歉,沒有符合條件的資料!' }).rows).toEqual([]);
    expect(parseMiIndexDay(null).rows).toEqual([]);
    expect(parseMiIndexDay({ stat: 'OK', date: '20261016', tables: [] }).rows).toEqual([]);
    expect(parseMiIndexDay({ stat: 'OK', date: '20261016', tables: [{ title: '每日收盤行情', fields: ['證券代號'], data: [['2330']] }] }).rows).toEqual([]);
    expect(parseMiIndexDay(json([row('2330', '1', '1', '1', '1', '1')], { date: 'bad' })).rows).toEqual([]);
  });
  it('1,380 筆規模的資料也能處理(含 ETF 與英數字代號)', () => {
    const data = Array.from({ length: 1380 }, (_, i) => row(i < 1000 ? String(1000 + i) : `00${i}A`, '1,000', '10', '11', '9', '10'));
    expect(parseMiIndexDay(json(data)).rows).toHaveLength(1380);
  });
});
