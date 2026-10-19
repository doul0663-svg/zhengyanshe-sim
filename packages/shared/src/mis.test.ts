import { describe, expect, it } from 'vitest';
import { buildExCh, chunk, parseMisItem, parseMisResponse } from './mis';

// 取自 2026-10-16 收盤後的真實 MIS 回傳(節錄)
const tsmc = {
  c: '2330', n: '台積電', ex: 'tse', z: '2420.0000', y: '2440.0000', o: '2430.0000', h: '2445.0000', l: '2420.0000',
  v: '33257', u: '2680.0000', w: '2200.0000', t: '13:30:00', d: '20261016',
  a: '2425.0000_2430.0000_2435.0000_2440.0000_2445.0000_', f: '698_394_491_604_525_',
  b: '2420.0000_2415.0000_2410.0000_2405.0000_2400.0000_', g: '508_776_958_498_1996_',
};

describe('parseMisItem', () => {
  it('解析個股', () => {
    const r = parseMisItem(tsmc)!;
    expect(r.code).toBe('2330');
    expect(r.name).toBe('台積電');
    expect(r.market).toBe('tse');
    expect(r.price).toBe(2420);
    expect(r.prevClose).toBe(2440);
    expect(r.limitUp).toBe(2680);
    expect(r.limitDown).toBe(2200);
    expect(r.volume).toBe(33257);
    expect(r.askPrices).toEqual([2425, 2430, 2435, 2440, 2445]);
    expect(r.bidVolumes).toEqual([508, 776, 958, 498, 1996]);
    expect(r.quoteTime).toBe('13:30:00');
  });
  it('z 為 "-" 且沒有 trade 時 price = null', () => {
    expect(parseMisItem({ ...tsmc, z: '-' })!.price).toBeNull();
  });
  it('z 為 "-" 但有 trade.z 時,價格取最近一筆成交價(2026-10-19 實測的格式)', () => {
    const r = parseMisItem({ ...tsmc, z: '-', trade: { t: '11:37:40', v: 5, z: '2400.0000', ft: 20 } })!;
    expect(r.price).toBe(2400);
  });
  it('z 有值時優先用 z', () => {
    expect(parseMisItem({ ...tsmc, z: '2410.0000', trade: { z: '2400.0000' } })!.price).toBe(2410);
  });
  it('trade 格式異常(沒有 z、z 是 "-"、不是物件)不會出錯,價格為 null', () => {
    expect(parseMisItem({ ...tsmc, z: '-', trade: {} })!.price).toBeNull();
    expect(parseMisItem({ ...tsmc, z: '-', trade: { z: '-' } })!.price).toBeNull();
    expect(parseMisItem({ ...tsmc, z: '-', trade: 'oops' })!.price).toBeNull();
  });
  it('上櫃', () => {
    expect(parseMisItem({ ...tsmc, ex: 'otc' })!.market).toBe('otc');
  });
  it('指數沒有五檔也不會出錯', () => {
    const r = parseMisItem({ c: 't00', n: '發行量加權股價指數', ex: 'tse', z: '47111.26', y: '46969.87' })!;
    expect(r.price).toBe(47111.26);
    expect(r.bidPrices).toEqual([]);
    expect(r.limitUp).toBeNull();
  });
  it('缺代號回傳 null', () => {
    expect(parseMisItem({ n: 'x' })).toBeNull();
  });
});

describe('parseMisResponse', () => {
  it('解析 msgArray', () => {
    expect(parseMisResponse({ msgArray: [tsmc], rtcode: '0000' })).toHaveLength(1);
  });
  it('格式異常回空陣列', () => {
    expect(parseMisResponse(null)).toEqual([]);
    expect(parseMisResponse({})).toEqual([]);
  });
});

describe('buildExCh / chunk', () => {
  it('組成 ex_ch', () => {
    expect(buildExCh([{ code: '2330', market: 'tse' }, { code: '6488', market: 'otc' }])).toBe('tse_2330.tw|otc_6488.tw');
  });
  it('切批', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });
});
