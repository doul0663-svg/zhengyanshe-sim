import { describe, expect, it } from 'vitest';
import { isoFromCompact, parseCompanyBasicTpex, parseCompanyBasicTwse, stripTitlePrefix } from './company-info';

describe('company-info 解析', () => {
  it('日期:YYYYMMDD 轉 ISO,不合理的日期當作沒有', () => {
    expect(isoFromCompact('19870221')).toBe('1987-02-21');
    expect(isoFromCompact('00000000')).toBeNull();
    expect(isoFromCompact('19871301')).toBeNull();
    expect(isoFromCompact('')).toBeNull();
    expect(isoFromCompact(undefined)).toBeNull();
  });

  it('總經理:去掉「總裁:」之類的職稱前綴', () => {
    expect(stripTitlePrefix('總裁: 魏哲家')).toBe('魏哲家');
    expect(stripTitlePrefix('鍾志清')).toBe('鍾志清');
    expect(stripTitlePrefix(null)).toBeNull();
  });

  it('上市:欄位對應、產業代碼轉中文、資本額轉整數', () => {
    const rows = parseCompanyBasicTwse([
      {
        公司代號: '2330', 公司名稱: '台灣積體電路製造股份有限公司', 公司簡稱: '台積電', 產業別: '24', 董事長: '魏哲家', 總經理: '總裁: 魏哲家',
        成立日期: '19870221', 上市日期: '19940905', 實收資本額: '259323700670', 已發行普通股數或TDR原股發行股數: '25932370067', 網址: 'https://www.tsmc.com',
      },
      { 公司代號: '', 公司名稱: 'x' },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual({
      stock_id: '2330', name: '台灣積體電路製造股份有限公司', short_name: '台積電', market: 'TWSE', industry: '半導體業', chairman: '魏哲家', general_manager: '魏哲家',
      established_date: '1987-02-21', listed_date: '1994-09-05', capital: 259323700670, issued_shares: 25932370067, website: 'https://www.tsmc.com',
    });
  });

  it('上櫃:欄位對應,網址沒有 http 時補上', () => {
    const rows = parseCompanyBasicTpex([
      {
        SecuritiesCompanyCode: '2221', CompanyName: '大甲永和機械工業股份有限公司', CompanyAbbreviation: '大甲', SecuritiesIndustryCode: '20', Chairman: '黃士峰', GeneralManager: '鍾志清',
        DateOfIncorporation: '19770819', DateOfListing: '20070801', 'Paidin.Capital.NTDollars': '423250000', IssueShares: '42325000', WebAddress: 'www.yhmco.com.tw',
      },
    ]);
    expect(rows[0]).toMatchObject({ stock_id: '2221', short_name: '大甲', market: 'TPEx', industry: '其他', capital: 423250000, issued_shares: 42325000, website: 'http://www.yhmco.com.tw' });
  });

  it('格式不對時回傳空陣列、缺欄位填 null', () => {
    expect(parseCompanyBasicTwse(null)).toEqual([]);
    expect(parseCompanyBasicTpex({})).toEqual([]);
    const r = parseCompanyBasicTwse([{ 公司代號: '1101', 公司名稱: '台灣水泥股份有限公司', 董事長: '－', 網址: '' }])[0]!;
    expect(r.short_name).toBe('台灣水泥股份有限公司');
    expect(r.chairman).toBeNull();
    expect(r.website).toBeNull();
    expect(r.capital).toBeNull();
    expect(r.issued_shares).toBeNull();
  });
});
