import { describe, expect, it } from 'vitest';
import {
  blsSeriesMap,
  compareToForecast,
  etToUtcIso,
  fomcStatementUrl,
  macroEventKey,
  macroHistory,
  macroPrevious,
  macroValue,
  parseFedTargetRange,
  parseFuturesDaily,
  parseInstitutional,
  parseMacroEventKey,
  parsePcr,
  parsePcrCsv,
  prevMonth,
  type BlsData,
} from './market-overview';

describe('parseFuturesDaily', () => {
  const row = (month: string, session: string, last: string, extra: Record<string, string> = {}) => ({
    Date: '20261016',
    Contract: 'TX',
    'ContractMonth(Week)': month,
    Open: '100',
    High: '110',
    Low: '90',
    Last: last,
    SettlementPrice: session === '一般' ? '105' : 'NULL',
    Volume: '1,000',
    OpenInterest: session === '一般' ? '50' : '-',
    TradingSession: session,
    ...extra,
  });

  it('取近月合約的日盤與夜盤,忽略週契約、遠月與其他商品', () => {
    const bars = parseFuturesDaily([
      row('202611', '一般', '999'),
      row('202610', '一般', '101'),
      row('202610', '盤後', '102'),
      row('202610W3', '一般', '777'),
      row('202610/202611', '一般', '555'),
      { ...row('202610', '一般', '888'), Contract: 'MTX' },
    ]);
    expect(bars).toHaveLength(2);
    const day = bars.find((b) => b.session === 'day')!;
    const night = bars.find((b) => b.session === 'night')!;
    expect(day.close).toBe(101);
    expect(night.close).toBe(102);
    expect(day.date).toBe('2026-10-16');
    expect(day.volume).toBe(1000);
  });

  it('NULL 與 - 轉成 null(夜盤沒有結算價與未平倉)', () => {
    const night = parseFuturesDaily([row('202610', '盤後', '102')])[0]!;
    expect(night.settle).toBeNull();
    expect(night.openInterest).toBeNull();
  });
});

describe('parsePcrCsv', () => {
  const csv = '﻿日期,賣權成交量,買權成交量,買賣權成交量比率%,賣權未平倉量,買權未平倉量,買賣權未平倉量比率%\r\n20261016,396499,446741,88.75,55093,81497,67.60\r\n20261015,191704,255629,74.99,77287,127036,60.84\r\n';
  it('解析比率並把百分比換成倍數', () => {
    const rows = parsePcrCsv(csv);
    expect(rows).toHaveLength(2);
    expect(rows[0]!).toMatchObject({ date: '2026-10-16', putVolume: 396499, callVolume: 446741, putOi: 55093, callOi: 81497 });
    expect(rows[0]!.pcrVolume).toBeCloseTo(0.8875, 6);
    expect(rows[0]!.pcrOi).toBeCloseTo(0.676, 6);
  });
  it('壞掉的列會被略過', () => {
    expect(parsePcrCsv('header\r\nabc,1,2,3,4,5,6\r\n,,,,,,')).toEqual([]);
  });
});

describe('parsePcr(CSV 與 JSON 兩種格式)', () => {
  const json = JSON.stringify([
    { Date: '20261016', PutVolume: '396499', CallVolume: '446741', 'PutCallVolumeRatio%': '88.75', PutOI: '55093', CallOI: '81497', 'PutCallOIRatio%': '67.60' },
    { Date: '20261015', PutVolume: '191704', CallVolume: '255629', 'PutCallVolumeRatio%': '74.99', PutOI: '77287', CallOI: '127036', 'PutCallOIRatio%': '60.84' },
  ]);
  const csv = ['﻿日期,賣權成交量,買權成交量,買賣權成交量比率%,賣權未平倉量,買權未平倉量,買賣權未平倉量比率%', '20261016,396499,446741,88.75,55093,81497,67.60', '20261015,191704,255629,74.99,77287,127036,60.84', ''].join('\r\n');
  it('JSON 與 CSV 解析結果完全一樣', () => {
    expect(parsePcr(json)).toHaveLength(2);
    expect(parsePcr(json)).toEqual(parsePcr(csv));
    expect(parsePcr(json)[0]!.pcrOi).toBe(0.676);
  });
  it('JSON 裡壞掉的列被略過;完全不是資料時回傳空陣列', () => {
    expect(parsePcr('[{"Date":"bad"}]')).toEqual([]);
    expect(parsePcr('<html>error</html>')).toEqual([]);
  });
});

describe('parseInstitutional', () => {
  it('只取臺股期貨三類法人', () => {
    const base = { Date: '20261016', 'OpenInterest(Long)': '10', 'OpenInterest(Short)': '4', 'OpenInterest(Net)': '6' };
    const rows = parseInstitutional([
      { ...base, ContractCode: '臺股期貨', Item: '外資及陸資' },
      { ...base, ContractCode: '臺股期貨', Item: '投信' },
      { ...base, ContractCode: '臺股期貨', Item: '自營商' },
      { ...base, ContractCode: '電子期貨', Item: '外資及陸資' },
      { ...base, ContractCode: '臺股期貨', Item: '其他' },
    ]);
    expect(rows.map((r) => r.investor).sort()).toEqual(['dealer', 'foreign', 'trust']);
    expect(rows[0]!).toMatchObject({ contract: 'TX', netOi: 6 });
  });
});

describe('etToUtcIso', () => {
  it('夏令時間(EDT = UTC-4)', () => expect(etToUtcIso('2026-07-02', '08:30')).toBe('2026-07-02T12:30:00.000Z'));
  it('冬令時間(EST = UTC-5)', () => expect(etToUtcIso('2026-11-06', '08:30')).toBe('2026-11-06T13:30:00.000Z'));
  it('轉換日當天:2027-03-14 起夏令,3/12 仍冬令', () => {
    expect(etToUtcIso('2027-03-12', '08:30')).toBe('2027-03-12T13:30:00.000Z');
    expect(etToUtcIso('2027-03-15', '08:30')).toBe('2027-03-15T12:30:00.000Z');
  });
  it('FOMC 14:00 ET', () => expect(etToUtcIso('2026-12-09', '14:00')).toBe('2026-12-09T19:00:00.000Z'));
});

describe('macro event key', () => {
  it('來回轉換', () => {
    const k = macroEventKey('cpi_yoy', '2026-10');
    expect(k).toBe('us_cpi_yoy:2026-10');
    expect(parseMacroEventKey(k)).toEqual({ kind: 'cpi_yoy', ref: '2026-10' });
    expect(parseMacroEventKey('us_unknown:2026-10')).toBeNull();
    expect(parseMacroEventKey('garbage')).toBeNull();
  });
});

describe('prevMonth', () => {
  it('跨年', () => {
    expect(prevMonth('2026-01')).toBe('2025-12');
    expect(prevMonth('2026-03', 12)).toBe('2025-03');
    expect(prevMonth('2026-10', 1)).toBe('2026-09');
  });
});

describe('macroValue', () => {
  const mk = (pairs: [string, number][]) => new Map(pairs);
  const d: BlsData = {
    payroll: mk([['2026-08', 159015], ['2026-09', 159044], ['2026-07', 158882]]),
    unrate: mk([['2026-09', 4.3333]]),
    cpiCoreNsa: mk([['2025-09', 330.804], ['2026-09', 339.287]]),
    cpiNsa: mk([['2025-09', 320], ['2026-09', 328]]),
  };
  it('非農 = 當月 − 前月(千人)', () => {
    expect(macroValue('nfp', '2026-09', d)).toBe(29);
    expect(macroPrevious('nfp', '2026-09', d)).toBe(133);
  });
  it('失業率四捨五入到一位', () => expect(macroValue('unrate', '2026-09', d)).toBe(4.3));
  it('CPI 與核心 CPI 年增率都用未季調指數對去年同月計算', () => {
    expect(macroValue('cpi_yoy', '2026-09', d)).toBe(2.5);
    expect(macroValue('cpi_core', '2026-09', d)).toBe(2.6); // BLS 公布的 2026 年 9 月核心 CPI 年增率
  });
  it('資料不足回傳 null', () => {
    expect(macroValue('nfp', '2026-10', d)).toBeNull();
    expect(macroValue('cpi_yoy', '2026-08', d)).toBeNull();
    expect(macroValue('fomc', '2026-09', d)).toBeNull();
  });
});

describe('blsSeriesMap', () => {
  it('只收月資料,忽略 M13 年平均', () => {
    const m = blsSeriesMap({ data: [{ year: '2026', period: 'M09', value: '1.5' }, { year: '2026', period: 'M13', value: '9' }, { year: '2026', period: 'M01', value: 'x' }] });
    expect([...m.entries()]).toEqual([['2026-09', 1.5]]);
  });
});

describe('compareToForecast', () => {
  it('依公布位數比較', () => {
    expect(compareToForecast(3.04, 3.0, 1)).toBe('inline'); // 都四捨五入成 3.0
    expect(compareToForecast(3.1, 3.0, 1)).toBe('above');
    expect(compareToForecast(150, 180, 0)).toBe('below');
  });
  it('缺資料回傳 null', () => {
    expect(compareToForecast(null, 1, 1)).toBeNull();
    expect(compareToForecast(1, null, 1)).toBeNull();
  });
});

describe('parseFedTargetRange', () => {
  const wrap = (s: string) => `<html><body><p>The Committee decided to ${s}, in support of the Federal Reserve's dual mandate. Next.</p></body></html>`;
  it('升息:取「to」之後的新區間,不被「1/4 percentage point」干擾', () => {
    expect(parseFedTargetRange(wrap('raise the target range for the federal funds rate by 1/4 percentage point to 3-3/4 to 4 percent'))).toEqual({ lower: 3.75, upper: 4 });
  });
  it('維持', () => {
    expect(parseFedTargetRange(wrap('maintain the target range for the federal funds rate at 3-1/2 to 3-3/4 percent'))).toEqual({ lower: 3.5, upper: 3.75 });
  });
  it('降息與標籤夾雜', () => {
    expect(parseFedTargetRange(wrap('lower the target range for the federal funds rate by 1/2 percentage point to 4<strong> </strong>to 4-1/4 percent'))).toEqual({ lower: 4, upper: 4.25 });
  });
  it('零利率區間(分數開頭)', () => {
    expect(parseFedTargetRange(wrap('maintain the target range for the federal funds rate at 0 to 1/4 percent'))).toEqual({ lower: 0, upper: 0.25 });
  });
  it('找不到或格式不符就回傳 null,不猜測', () => {
    expect(parseFedTargetRange('<p>nothing here</p>')).toBeNull();
    expect(parseFedTargetRange(wrap('maintain the target range for the federal funds rate'))).toBeNull();
    expect(parseFedTargetRange(wrap('maintain the target range for the federal funds rate at 4 to 3 percent'))).toBeNull();
  });
});

describe('fomcStatementUrl', () => {
  it('依決策日組出聲明稿網址', () => {
    expect(fomcStatementUrl('2026-09-16')).toBe('https://www.federalreserve.gov/newsevents/pressreleases/monetary20260916a.htm');
  });
});

describe('macroHistory', () => {
  it('依月份由舊到新輸出,數值與單月計算一致,沒有資料的月份略過', () => {
    const d: BlsData = {
      payroll: new Map([['2026-07', 100], ['2026-08', 130], ['2026-09', 120]]),
      unrate: new Map([['2026-08', 4.1], ['2026-09', 4.2]]),
      cpiCoreNsa: new Map([['2025-09', 100], ['2026-09', 102]]),
      cpiNsa: new Map([['2025-09', 100], ['2026-09', 103]]),
    };
    const h = macroHistory(d, 3);
    expect(h.nfp).toEqual([{ ref: '2026-08', value: 30 }, { ref: '2026-09', value: -10 }]);
    expect(h.unrate.map((p) => p.ref)).toEqual(['2026-07'].filter(() => false).concat(['2026-08', '2026-09']));
    expect(h.cpi_core).toEqual([{ ref: '2026-09', value: 2 }]);
    expect(h.cpi_yoy).toEqual([{ ref: '2026-09', value: 3 }]);
  });
});
