import { describe, expect, it } from 'vitest';
import {
  lastMonths, parseNum, parseRocCompact, parseRocDate,
  parseTpexDayAll, parseTpexStockDay, parseTwseDayAll, parseTwseStockDay,
} from './history';

describe('基本解析', () => {
  it('parseNum', () => {
    expect(parseNum('2,395.00')).toBe(2395);
    expect(parseNum('+35.00')).toBe(35);
    expect(parseNum('--')).toBeNull();
    expect(parseNum('')).toBeNull();
    expect(parseNum('abc')).toBeNull();
    expect(parseNum(undefined)).toBeNull();
  });
  it('民國年轉西元', () => {
    expect(parseRocDate('115/09/01')).toBe('2026-09-01');
    expect(parseRocDate('99/01/04')).toBe('2010-01-04');
    expect(parseRocCompact('1151016')).toBe('2026-10-16');
    expect(parseRocDate('bad')).toBeNull();
  });
});

describe('證交所個股月歷史(真實樣本:2330 2026-09)', () => {
  const sample = {
    stat: 'OK',
    data: [
      ['115/09/01', '31,855,287', '77,463,413,685', '2,395.00', '2,440.00', '2,390.00', '2,440.00', '+35.00', '65,271', ''],
      ['115/09/02', '25,151,394', '60,261,105,308', '2,415.00', '2,420.00', '2,385.00', '2,385.00', '-55.00', '198,779', ''],
    ],
  };
  it('解析 OHLC,成交量由股換算成張', () => {
    const bars = parseTwseStockDay(sample);
    expect(bars).toHaveLength(2);
    expect(bars[0]).toEqual({ date: '2026-09-01', open: 2395, high: 2440, low: 2390, close: 2440, volume: 31855 });
    expect(bars[1]!.close).toBe(2385);
  });
  it('查無資料(stat 非 OK)回空陣列', () => {
    expect(parseTwseStockDay({ stat: '很抱歉，沒有符合條件的資料!', total: 0 })).toEqual([]);
    expect(parseTwseStockDay(null)).toEqual([]);
  });
  it('價格為 "--" 的列被略過', () => {
    const bars = parseTwseStockDay({
      stat: 'OK',
      data: [['115/09/03', '0', '0', '--', '--', '--', '--', '0.00', '0', '']],
    });
    expect(bars).toEqual([]);
  });
});

describe('櫃買個股月歷史(真實樣本:6488 2026-09)', () => {
  it('成交量已是張,不再換算', () => {
    const bars = parseTpexStockDay({
      tables: [{ data: [['115/09/01', '12,770', '12,430,205', '908.00', '998.00', '908.00', '994.00', '82.00', '31,831']] }],
    });
    expect(bars[0]).toEqual({ date: '2026-09-01', open: 908, high: 998, low: 908, close: 994, volume: 12770 });
  });
  it('空資料', () => {
    expect(parseTpexStockDay({ tables: [] })).toEqual([]);
    expect(parseTpexStockDay({})).toEqual([]);
  });
});

describe('全部個股單日資料', () => {
  it('證交所 STOCK_DAY_ALL', () => {
    const rows = parseTwseDayAll([
      { Date: '1151016', Code: '00400A', OpeningPrice: '15.05', HighestPrice: '15.16', LowestPrice: '14.90', ClosingPrice: '15.01', TradeVolume: '27595457' },
      { Date: '1151016', Code: '9999', OpeningPrice: '', HighestPrice: '', LowestPrice: '', ClosingPrice: '', TradeVolume: '0' },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual({
      code: '00400A',
      bar: { date: '2026-10-16', open: 15.05, high: 15.16, low: 14.9, close: 15.01, volume: 27595 },
    });
  });
  it('櫃買全部個股日資料(股數換算成張)', () => {
    const rows = parseTpexDayAll([
      { Date: '1151016', SecuritiesCompanyCode: '006201', Open: '44.41', High: '44.85', Low: '43.85', Close: '44.59', TradingShares: '13503942' },
    ]);
    expect(rows[0]!.bar).toEqual({ date: '2026-10-16', open: 44.41, high: 44.85, low: 43.85, close: 44.59, volume: 13504 });
  });
  it('非陣列回空', () => {
    expect(parseTwseDayAll({})).toEqual([]);
    expect(parseTpexDayAll(null)).toEqual([]);
  });
});

describe('lastMonths', () => {
  it('跨年往前推,由舊到新', () => {
    expect(lastMonths('2026-02-15', 4)).toEqual([
      { y: 2025, m: 11 }, { y: 2025, m: 12 }, { y: 2026, m: 1 }, { y: 2026, m: 2 },
    ]);
  });
  it('13 個月含當月', () => {
    const r = lastMonths('2026-10-18', 13);
    expect(r).toHaveLength(13);
    expect(r[0]).toEqual({ y: 2025, m: 10 });
    expect(r[12]).toEqual({ y: 2026, m: 10 });
  });
});
