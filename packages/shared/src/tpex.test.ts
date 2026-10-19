import { describe, expect, it } from 'vitest';
import { parseTpexCompanies, parseTpexInstitutional, parseTpexMargin, parseTpexOtcDay, parseTpexValuation } from './tpex';

const dayJson = {
  stat: 'ok',
  date: '20261016',
  tables: [
    {
      date: '115/10/16',
      fields: ['代號', '名稱', '收盤 ', '漲跌', '開盤 ', '最高 ', '最低', '成交股數  ', ' 成交金額(元)'],
      data: [
        ['2221', '大甲', '122.00', '-4.50', '114.00', '137.50', '114.00', '9,997,000', '1,271,533,500'],
        ['00411A', '主動統一前沿科技', '10.15', '+0.05', '10.17', '10.19', '10.07', '13,452,000', '1'],
        ['3293', '鈊象', '--', '--', '--', '--', '--', '0', '0'],
      ],
    },
  ],
};

describe('tpex 解析', () => {
  it('日 K:欄位名稱帶空白也能對上,只留 4 碼股票,股數換成張', () => {
    const r = parseTpexOtcDay(dayJson);
    expect(r.date).toBe('2026-10-16');
    expect(r.rows).toEqual([{ code: '2221', bar: { date: '2026-10-16', open: 114, high: 137.5, low: 114, close: 122, volume: 9997 } }]);
  });
  it('格式不對時回傳空結果、不丟例外', () => {
    expect(parseTpexOtcDay(null)).toEqual({ date: null, rows: [] });
    expect(parseTpexOtcDay({ tables: [{ fields: ['代號'], data: [] }] }).rows).toEqual([]);
  });

  it('法人:外資取合計、自營商取合計,股數換成張', () => {
    const row = ['2221', '大甲', '0', '0', '0', '0', '0', '0', '100', '372,000', '-272,000', '0', '0', '0', '0', '0', '0', '0', '0', '0', '10,000', '128,000', '-118,000', '-390,000'];
    const fields = Array.from({ length: 24 }, (_, i) => `f${i}`);
    const m = parseTpexInstitutional({ tables: [{ date: '115/10/16', fields, data: [row] }] });
    expect(m?.get('2221')).toEqual({ foreign: -272, trust: 0, dealer: -118 });
  });
  it('法人:欄位數不對時回傳 null', () => {
    expect(parseTpexInstitutional({ tables: [{ date: '115/10/16', fields: ['a'], data: [] }] })).toBeNull();
  });

  it('融資融券:用欄位名稱找餘額', () => {
    const m = parseTpexMargin({ tables: [{ date: '115/10/16', fields: ['代號', '名稱', '資餘額', '券餘額'], data: [['2221', '大甲', '1,341', '938']] }] });
    expect(m?.get('2221')).toEqual({ margin: 1341, short: 938 });
  });

  it('估值:本益比、淨值比、殖利率', () => {
    const m = parseTpexValuation({ tables: [{ date: '115/10/16', fields: ['股票代號', '公司名稱', '本益比', '每股股利', '股利年度', '殖利率(%)', '股價淨值比', '財報年/季'], data: [['2221', '大甲', '40.26', '1.5', 114, '1.23', '4.76', '115Q2']] }] });
    expect(m?.get('2221')).toEqual({ close: null, pe: 40.26, pb: 4.76, dividendYield: 1.23, fiscal: '115Q2' });
  });

  it('公司清單:簡稱與產業別,排除非 4 碼', () => {
    const m = parseTpexCompanies([
      { SecuritiesCompanyCode: '2221', CompanyAbbreviation: '大甲', SecuritiesIndustryCode: '20' },
      { SecuritiesCompanyCode: '00411A', CompanyAbbreviation: 'x', SecuritiesIndustryCode: '91' },
    ]);
    expect([...m.keys()]).toEqual(['2221']);
    expect(m.get('2221')).toEqual({ name: '大甲', industry: '20' });
  });
});
