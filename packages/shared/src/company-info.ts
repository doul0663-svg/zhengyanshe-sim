import { INDUSTRY_NAMES } from './heatmap';
import { parseNum } from './history';

/**
 * 公司簡介(官方資料來源版)。分層:
 *  - company_basic:全市場基本資料,證交所/櫃買 OpenAPI 每週同步(免 AI)
 *  - company_subsidiaries:財報附註的子公司表格轉錄(站外用 Prompt A 整理後匯入,免 AI 改寫)
 *  - company_profile:年報章節整理的敘述(站外用 Prompt B 產生後匯入,標示 AI 草稿)
 *  - profile_requests:使用者按「申請建立」的佇列
 * 這裡是純函式與型別(沒有網路、沒有資料庫),可單元測試。
 */

export const MOAT_SOURCES = [
  { key: 'intangible', name: '無形資產', desc: '專利、品牌、特許或法規許可,讓對手難以複製或進入。' },
  { key: 'switching', name: '轉換成本', desc: '客戶換供應商要付出高成本(時間、風險、重新驗證),所以不輕易更換。' },
  { key: 'network', name: '網路效應', desc: '使用者或參與者愈多,對每個人就愈有價值,後進者很難追上。' },
  { key: 'cost', name: '成本優勢', desc: '能用更低的成本生產或取得資源(製程、地點、獨家來源),對手難以跟進。' },
  { key: 'scale', name: '有效規模', desc: '市場只夠少數幾家營利,新進者即使進入也難以獲利。' },
] as const;

export type MoatKey = (typeof MOAT_SOURCES)[number]['key'];
export type MoatLevel = '強' | '中' | '弱' | '無';

export interface CompanyBasic {
  stock_id: string;
  name: string;
  short_name: string;
  market: 'TWSE' | 'TPEx';
  industry: string | null;
  chairman: string | null;
  general_manager: string | null;
  /** YYYY-MM-DD */
  established_date: string | null;
  listed_date: string | null;
  /** 實收資本額(元) */
  capital: number | null;
  /** 已發行普通股數(股),算市值用:股價 × 已發行股數 */
  issued_shares: number | null;
  website: string | null;
}

export interface CompanySubsidiary {
  sub_name: string;
  sub_stock_id: string | null;
  /** 持股比例 % */
  stake: number | null;
  consolidated: boolean | null;
  /** 關係:子公司 / 孫公司 / 轉投資(沒標示是 null) */
  relation?: string | null;
  business: string | null;
  source: string;
  source_year: number;
}

export interface CompanyProfileRow {
  stock_id: string;
  source_year: number;
  group_name: string | null;
  products: string | null;
  position: string | null;
  competitors: { name: string; stock_id?: string | null; aspect?: string | null; note?: string | null }[];
  moat: Partial<Record<MoatKey, { level: MoatLevel; reason: string }>> & { summary?: string };
  sources: string[];
  status: 'draft' | 'reviewed';
  generated_at: string;
}

const clean = (v: unknown) => {
  const s = String(v ?? '').replace(/\s+/g, ' ').trim();
  return s === '' || s === '－' || s === '-' || s === '--' ? null : s;
};

/** 證交所/櫃買的日期是 YYYYMMDD;年份不合理(例如 0000)或不是真的日期就當作沒有 */
export function isoFromCompact(v: unknown): string | null {
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(String(v ?? '').trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 1900 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

/** 總經理欄位有時是「總裁: 魏哲家」,去掉職稱前綴只留姓名 */
export function stripTitlePrefix(v: string | null): string | null {
  if (!v) return null;
  return v.replace(/^[^:：]{1,12}[:：]\s*/, '').trim() || null;
}

const capitalOf = (v: unknown) => {
  const n = parseNum(v);
  return n !== null && n > 0 ? Math.round(n) : null;
};

const sharesOf = (v: unknown) => {
  const n = parseNum(v);
  return n !== null && n > 0 ? Math.round(n) : null;
};

const websiteOf = (v: unknown) => {
  const s = clean(v);
  return s && /^https?:\/\//i.test(s) ? s : s ? `http://${s}` : null;
};

const industryOf = (code: unknown) => INDUSTRY_NAMES[String(code ?? '').trim()] ?? null;

/** 證交所 OpenAPI t187ap03_L(上市公司基本資料) */
export function parseCompanyBasicTwse(json: unknown): CompanyBasic[] {
  if (!Array.isArray(json)) return [];
  const out: CompanyBasic[] = [];
  for (const r of json as Record<string, unknown>[]) {
    const stock_id = String(r['公司代號'] ?? '').trim();
    const name = clean(r['公司名稱']);
    if (!stock_id || stock_id.length > 10 || !name) continue;
    out.push({
      stock_id,
      name,
      short_name: clean(r['公司簡稱']) ?? name,
      market: 'TWSE',
      industry: industryOf(r['產業別']),
      chairman: clean(r['董事長']),
      general_manager: stripTitlePrefix(clean(r['總經理'])),
      established_date: isoFromCompact(r['成立日期']),
      listed_date: isoFromCompact(r['上市日期']),
      capital: capitalOf(r['實收資本額']),
      issued_shares: sharesOf(r['已發行普通股數或TDR原股發行股數']),
      website: websiteOf(r['網址']),
    });
  }
  return out;
}

/** 櫃買 OpenAPI mopsfin_t187ap03_O(上櫃公司基本資料) */
export function parseCompanyBasicTpex(json: unknown): CompanyBasic[] {
  if (!Array.isArray(json)) return [];
  const out: CompanyBasic[] = [];
  for (const r of json as Record<string, unknown>[]) {
    const stock_id = String(r['SecuritiesCompanyCode'] ?? '').trim();
    const name = clean(r['CompanyName']);
    if (!stock_id || stock_id.length > 10 || !name) continue;
    out.push({
      stock_id,
      name,
      short_name: clean(r['CompanyAbbreviation']) ?? name,
      market: 'TPEx',
      industry: industryOf(r['SecuritiesIndustryCode']),
      chairman: clean(r['Chairman']),
      general_manager: stripTitlePrefix(clean(r['GeneralManager'])),
      established_date: isoFromCompact(r['DateOfIncorporation']),
      listed_date: isoFromCompact(r['DateOfListing']),
      capital: capitalOf(r['Paidin.Capital.NTDollars']),
      issued_shares: sharesOf(r['IssueShares']),
      website: websiteOf(r['WebAddress']),
    });
  }
  return out;
}
