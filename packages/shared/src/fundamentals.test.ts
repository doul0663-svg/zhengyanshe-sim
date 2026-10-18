import { describe, expect, it } from 'vitest';
import {
  computeTargetPrice, fundamentalSignals, impliedEpsTtm, parseBwibbuDay, parseIncomeCi, parseMopsRevenueHtml,
  parseRevenueOpenApi, percentile, riverBands, rocYearMonth, singleQuarterEps, MIN_PE_POINTS, type PricePe,
} from './fundamentals';
import { FUNDAMENTAL_SIGNAL_TEXTS, TARGET_PRICE_DISCLAIMER } from './fundamentals-texts';

describe('parseBwibbuDay(真實樣本:2330 2026-10-16)', () => {
  const json = {
    stat: 'OK',
    data: [
      ['2330', '台積電', '2,420.00', '0.91', 114, '28.05', '9.76', '115/2'],
      ['9999', '虧損公司', '15.00', '0.00', 114, '-', '1.20', '115/2'],
    ],
  };
  it('解析收盤、殖利率、本益比、淨值比、財報期別', () => {
    expect(parseBwibbuDay(json)!.get('2330')).toEqual({ close: 2420, dividendYield: 0.91, pe: 28.05, pb: 9.76, fiscal: '115/2' });
  });
  it('虧損公司本益比為空 → null', () => {
    expect(parseBwibbuDay(json)!.get('9999')!.pe).toBeNull();
  });
  it('stat 非 OK → null', () => {
    expect(parseBwibbuDay({ stat: '很抱歉，沒有符合條件的資料!' })).toBeNull();
  });
});

describe('月營收', () => {
  const html = `<table><tr align=right><td align=center>2330</td><td align=left>台積電</td><td nowrap> 514,805,337</td><td nowrap> 467,580,548</td><td nowrap> 335,771,691</td><td nowrap> 10.09</td><Td nowrap> 53.32</td><td nowrap> 3,386,869,575</td><td nowrap> 2,431,982,931</td><td nowrap> 39.26</td><td align=left>因先進製程產品需求增加所致。</td></tr>
  <tr><td>公司代號</td><td>公司名稱</td></tr></table>`;
  it('解析觀測站頁面(真實樣本:2330 2026-08)', () => {
    const m = parseMopsRevenueHtml(html);
    expect(m.size).toBe(1);
    expect(m.get('2330')).toEqual({ revenue: 514805337, prevMonth: 467580548, lastYear: 335771691, mom: 10.09, yoy: 53.32 });
  });
  it('民國年月轉西元', () => {
    expect(rocYearMonth('11509')).toBe('2026-09');
    expect(rocYearMonth('bad')).toBeNull();
  });
  it('OpenAPI 最新月(真實樣本:2330 2026-09)', () => {
    const m = parseRevenueOpenApi([
      { 資料年月: '11509', 公司代號: '2330', '營業收入-當月營收': '511857399', '營業收入-上月營收': '514805337', '營業收入-去年當月營收': '330980920', '營業收入-上月比較增減(%)': '-0.5726315925897248', '營業收入-去年同月增減(%)': '54.64861207105231' },
    ]);
    expect(m.get('2330')).toMatchObject({ yearMonth: '2026-09', revenue: 511857399, yoy: 54.64861207105231 });
    expect(parseRevenueOpenApi(null).size).toBe(0);
  });
});

describe('EPS', () => {
  it('解析累計 EPS(真實樣本:2330 115 年第 2 季 = 49.33)', () => {
    const m = parseIncomeCi([{ 年度: '115', 季別: '2', 公司代號: '2330', '基本每股盈餘（元）': '49.33' }]);
    expect(m.get('2330')).toEqual({ year: 2026, quarter: 2, epsYtd: 49.33 });
  });
  it('累計轉單季', () => {
    expect(singleQuarterEps(22.08, 1, null)).toBe(22.08);
    expect(singleQuarterEps(49.33, 2, 22.08)).toBe(27.25);
    expect(singleQuarterEps(49.33, 2, null)).toBeNull();
  });
});

describe('percentile / impliedEps', () => {
  it('線性內插', () => {
    expect(percentile([10, 20, 30, 40, 50], 0.5)).toBe(30);
    expect(percentile([10, 20, 30, 40, 50], 0.2)).toBe(18);
    expect(percentile([10, 20, 30, 40, 50], 0)).toBe(10);
    expect(percentile([10, 20, 30, 40, 50], 1)).toBe(50);
    expect(percentile([5], 0.8)).toBe(5);
  });
  it('近四季 EPS = 收盤 ÷ 本益比(2330:2420 ÷ 28.05 ≈ 86.28)', () => {
    expect(impliedEpsTtm(2420, 28.05)).toBeCloseTo(86.275, 2);
    expect(impliedEpsTtm(100, null)).toBeNull();
    expect(impliedEpsTtm(100, 0)).toBeNull();
    expect(impliedEpsTtm(null, 10)).toBeNull();
  });
});

/** 產生 n 天序列:本益比在 [10, 30] 之間均勻分布,收盤固定使 EPS = 5 */
const mk = (n: number, lastPe: number | null = 20): PricePe[] =>
  Array.from({ length: n }, (_, i) => {
    const pe = i === n - 1 ? lastPe : 10 + (20 * i) / (n - 1);
    return { date: `d${i}`, close: pe === null ? 100 : pe * 5, pe };
  });

describe('computeTargetPrice', () => {
  it('資料足夠:EPS × 百分位', () => {
    const s = mk(300, 20);
    const t = computeTargetPrice(s);
    expect(t.status).toBe('ok');
    expect(t.epsTtm).toBe(5);
    // 本益比 10~30 均勻分布 → P20 ≈ 14、P50 ≈ 20、P80 ≈ 26
    expect(t.p20).toBeCloseTo(14, 0);
    expect(t.p50).toBeCloseTo(20, 0);
    expect(t.p80).toBeCloseTo(26, 0);
    expect(t.low).toBeCloseTo(5 * t.p20!, 1);
    expect(t.mid).toBeCloseTo(5 * t.p50!, 1);
    expect(t.high).toBeCloseTo(5 * t.p80!, 1);
    expect(t.low!).toBeLessThan(t.mid!);
    expect(t.mid!).toBeLessThan(t.high!);
    expect(t.peRank).toBeGreaterThan(0.4);
    expect(t.peRank).toBeLessThan(0.6);
  });
  it('資料不足 240 筆 → 資料不足,不硬算', () => {
    const t = computeTargetPrice(mk(239));
    expect(t).toMatchObject({ status: 'insufficient_data', low: null, mid: null, high: null });
    expect(computeTargetPrice(mk(MIN_PE_POINTS)).status).toBe('ok');
  });
  it('最新本益比為空(虧損)→ 不適用', () => {
    expect(computeTargetPrice(mk(300, null))).toMatchObject({ status: 'loss_making', low: null });
  });
  it('沒有資料', () => {
    expect(computeTargetPrice([]).status).toBe('insufficient_data');
  });
  it('河流圖:每天 EPS × 固定百分位', () => {
    const s = mk(3, 20).map((x) => ({ ...x, pe: 10, close: 50 })); // EPS = 5
    const b = riverBands(s, { p20: 12, p50: 20, p80: 28 });
    expect(b[0]).toEqual({ date: 'd0', low: 60, mid: 100, high: 140 });
    expect(riverBands([{ date: 'x', close: 10, pe: null }], { p20: 1, p50: 2, p80: 3 })[0]).toEqual({ date: 'x', low: null, mid: null, high: null });
  });
});

describe('基本面訊號', () => {
  const rev = (...ys: (number | null)[]) => ys.map((yoy, i) => ({ yearMonth: `2026-0${i + 1}`, yoy }));
  const keys = (s: { key: string }[]) => s.map((x) => x.key);
  it('營收年增 > 20% → 偏多;> 50% 強度 3', () => {
    const s = fundamentalSignals(rev(5, 25), []).find((x) => x.key === 'revenue_yoy_up')!;
    expect(s).toMatchObject({ direction: '偏多', strength: 2, category: '基本面' });
    expect(s.name).toBe('營收年增 25.0%');
    expect(fundamentalSignals(rev(5, 54.6), []).find((x) => x.key === 'revenue_yoy_up')!.strength).toBe(3);
  });
  it('剛好 20% 不觸發', () => {
    expect(keys(fundamentalSignals(rev(20), []))).not.toContain('revenue_yoy_up');
  });
  it('營收年減 < −20% → 偏空', () => {
    expect(fundamentalSignals(rev(-25), []).find((x) => x.key === 'revenue_yoy_down')).toMatchObject({ direction: '偏空', strength: 2 });
    expect(keys(fundamentalSignals(rev(-20), []))).not.toContain('revenue_yoy_down');
  });
  it('連續 3 個月年增 > 0', () => {
    expect(keys(fundamentalSignals(rev(1, 2, 3), []))).toContain('revenue_growth_streak');
    expect(keys(fundamentalSignals(rev(1, 0, 3), []))).not.toContain('revenue_growth_streak');
    expect(keys(fundamentalSignals(rev(2, 3), []))).not.toContain('revenue_growth_streak');
    expect(keys(fundamentalSignals(rev(1, null, 3), []))).not.toContain('revenue_growth_streak');
  });
  it('本益比偏低 / 偏高(相對自身 20% / 80% 百分位)', () => {
    const low = fundamentalSignals([], mk(300, 11));
    expect(low.find((x) => x.key === 'pe_low')).toMatchObject({ direction: '偏多' });
    const high = fundamentalSignals([], mk(300, 29));
    expect(high.find((x) => x.key === 'pe_high')).toMatchObject({ direction: '偏空' });
    expect(keys(fundamentalSignals([], mk(300, 20)))).toEqual([]);
  });
  it('本益比歷史不足時不產生本益比訊號', () => {
    expect(keys(fundamentalSignals([], mk(100, 11)))).toEqual([]);
  });
});

describe('文案規範', () => {
  it('每則都有說明與限制,不使用指令式買賣用語', () => {
    for (const [k, t] of Object.entries(FUNDAMENTAL_SIGNAL_TEXTS)) {
      expect(t.explanation.length, k).toBeGreaterThan(10);
      expect(t.limitation.length, k).toBeGreaterThan(10);
      for (const w of ['買進', '賣出', '建議進場', '建議買', '建議賣', '加碼']) {
        expect(`${t.name}${t.explanation}${t.limitation}`.includes(w), `${k} 含「${w}」`).toBe(false);
      }
    }
  });
  it('目標價免責文字符合規格書要求', () => {
    expect(TARGET_PRICE_DISCLAIMER).toBe('此為依歷史本益比推算的模型數值,非任何機構之目標價,僅供教學參考。');
  });
});
