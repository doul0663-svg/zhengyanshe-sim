import { describe, expect, it } from 'vitest';
import {
  aggregateIndustries,
  buildHeatStocks,
  changePct,
  decodeHeat,
  encodeHeat,
  industryNet,
  netValue,
  parseCompanyIndustry,
  parseHeatDayAll,
  squarify,
  type HeatStock,
  type Rect,
} from './heatmap';

const day = [
  { Date: '1151016', Code: '2330', Name: '台積電', ClosingPrice: '1000.00', Change: '10.0000', TradeValue: '50000000000' },
  { Date: '1151016', Code: '2454', Name: '聯發科', ClosingPrice: '1500.00', Change: '-30.0000', TradeValue: '10000000000' },
  { Date: '1151016', Code: '00400A', Name: '某 ETF', ClosingPrice: '15.01', Change: '0.07', TradeValue: '415025661' },
  { Date: '1151016', Code: '1101', Name: '台泥', ClosingPrice: '', Change: '0', TradeValue: '0' },
];
const companies = parseCompanyIndustry([
  { 公司代號: '2330', 公司簡稱: '台積電', 產業別: '24' },
  { 公司代號: '2454', 公司簡稱: '聯發科', 產業別: '24' },
  { 公司代號: '1101', 公司簡稱: '台泥', 產業別: '01' },
]);

describe('parseHeatDayAll', () => {
  it('解析日期、收盤、漲跌、成交金額,略過沒成交的', () => {
    const r = parseHeatDayAll(day);
    expect(r.date).toBe('2026-10-16');
    expect(r.rows.map((x) => x.code)).toEqual(['2330', '2454', '00400A']);
    expect(r.rows[1]).toMatchObject({ close: 1500, change: -30, value: 10_000_000_000 });
  });
  it('不是陣列時回傳空', () => expect(parseHeatDayAll({ x: 1 })).toEqual({ date: null, rows: [] }));
});

describe('buildHeatStocks', () => {
  const inst = new Map([['2330', { foreign: 1000, trust: -200, dealer: 50 }]]);
  const stocks = buildHeatStocks(parseHeatDayAll(day).rows, companies, inst);
  it('只留有產業別的上市公司(ETF 被排除)', () => expect(stocks.map((s) => s.code)).toEqual(['2330', '2454']));
  it('前一日收盤 = 收盤 − 漲跌;漲跌幅正確', () => {
    expect(stocks[0]!.prev).toBe(990);
    expect(changePct(stocks[0]!)).toBeCloseTo(1.0101, 3);
    expect(changePct(stocks[1]!)).toBeCloseTo(-1.9608, 3);
  });
  it('法人已公布但 T86 沒列出的股票視為 0;整份法人資料尚未公布時才是 null', () => {
    expect(stocks[0]!.foreign).toBe(1000);
    expect(stocks[1]!.foreign).toBe(0);
    expect(stocks[1]!.dealer).toBe(0);
    const noInst = buildHeatStocks(parseHeatDayAll(day).rows, companies, null);
    expect(noInst[0]!.foreign).toBeNull();
    expect(noInst[1]!.trust).toBeNull();
  });
  it('前一日收盤不為正的資料被略過', () => {
    const bad = buildHeatStocks([{ code: '2330', name: 'x', close: 10, change: 10, value: 1 }], companies, null);
    expect(bad).toEqual([]);
  });
});

describe('netValue / industry', () => {
  const mk = (code: string, ind: string, close: number, prev: number, value: number, f: number | null, t: number | null, d: number | null): HeatStock => ({ code, name: code, industry: ind, close, prev, value, foreign: f, trust: t, dealer: d });
  const stocks = [mk('A', '24', 100, 100, 600, 10, 0, 0), mk('B', '24', 110, 100, 400, -5, 2, 1), mk('C', '01', 50, 50, 100, null, null, null)];
  it('買賣超金額 = 張數 × 1000 × 收盤價', () => {
    expect(netValue(stocks[0]!, 'foreign')).toBe(10 * 1000 * 100);
    expect(netValue(stocks[1]!, 'all')).toBe((-5 + 2 + 1) * 1000 * 110);
    expect(netValue(stocks[2]!, 'trust')).toBeNull();
  });
  it('產業彙總:成交金額加權平均漲跌幅、依成交金額排序', () => {
    const agg = aggregateIndustries(stocks);
    expect(agg.map((a) => a.industry)).toEqual(['24', '01']);
    expect(agg[0]!.value).toBe(1000);
    expect(agg[0]!.changePct).toBeCloseTo((0 * 600 + 10 * 400) / 1000, 6); // A 0%、B +10%
    expect(agg[0]!.name).toBe('半導體業');
  });
  it('產業買賣超:全部有資料才加總,任一檔缺就是 null', () => {
    const agg = aggregateIndustries(stocks);
    expect(industryNet(agg[0]!, 'foreign')).toBe(10 * 1000 * 100 + -5 * 1000 * 110);
    expect(industryNet(agg[1]!, 'foreign')).toBeNull();
  });
});

describe('encode / decode', () => {
  it('來回轉換不變', () => {
    const s: HeatStock[] = [{ code: '2330', name: '台積電', industry: '24', close: 1000, prev: 990, value: 5e10, foreign: 1, trust: null, dealer: -3 }];
    expect(decodeHeat(encodeHeat(s))).toEqual(s);
  });
});

describe('squarify', () => {
  const area = (r: Rect) => r.w * r.h;
  const overlap = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  const R: Rect = { x: 0, y: 0, w: 600, h: 400 };
  const items = [6, 6, 4, 3, 2, 2, 1].map((v, i) => ({ item: i, value: v }));

  it('面積加總等於容器、每塊面積與 value 成正比', () => {
    const out = squarify(items, R);
    expect(out).toHaveLength(7);
    expect(out.reduce((a, o) => a + area(o.rect), 0)).toBeCloseTo(area(R), 6);
    const total = 24;
    for (const o of out) expect(area(o.rect) / area(R)).toBeCloseTo(items[o.item]!.value / total, 6);
  });
  it('每塊都在容器內、彼此不重疊', () => {
    const out = squarify(items, R);
    for (const o of out) {
      expect(o.rect.x).toBeGreaterThanOrEqual(-1e-9);
      expect(o.rect.y).toBeGreaterThanOrEqual(-1e-9);
      expect(o.rect.x + o.rect.w).toBeLessThanOrEqual(R.w + 1e-9);
      expect(o.rect.y + o.rect.h).toBeLessThanOrEqual(R.h + 1e-9);
    }
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) expect(overlap(out[i]!.rect, out[j]!.rect)).toBeLessThan(1e-6);
  });
  it('方塊比例不會太極端(最差長寬比小於 4)', () => {
    for (const o of squarify(items, R)) expect(Math.max(o.rect.w / o.rect.h, o.rect.h / o.rect.w)).toBeLessThan(4);
  });
  it('單一項目填滿容器;value ≤ 0 與空輸入回傳空', () => {
    expect(squarify([{ item: 'a', value: 5 }], R)[0]!.rect).toEqual(R);
    expect(squarify([{ item: 'a', value: 0 }], R)).toEqual([]);
    expect(squarify([], R)).toEqual([]);
    expect(squarify(items, { x: 0, y: 0, w: 0, h: 10 })).toEqual([]);
  });
  it('容器的位置偏移(x、y 不為 0)也正確', () => {
    const out = squarify(items, { x: 100, y: 50, w: 300, h: 200 });
    expect(Math.min(...out.map((o) => o.rect.x))).toBeCloseTo(100, 6);
    expect(Math.min(...out.map((o) => o.rect.y))).toBeCloseTo(50, 6);
  });
});
