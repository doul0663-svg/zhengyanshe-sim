/**
 * 公司概況:所屬集團/母子公司、產業地位與核心產品、主要競爭者、護城河。
 *
 * 這些內容沒有官方的結構化資料來源(證交所 OpenAPI 實測沒有集團、子公司、競爭者資料),
 * 所以採「AI 查公開資料整理成草稿 → 每一項附來源 → 幹部審核通過才對社員顯示」。
 * 事實(持股比例、市占率等)必須附來源;「護城河強弱」是分析意見,不是事實,畫面上要明講。
 *
 * 護城河的五種來源參考 Pat Dorsey《The Little Book That Builds Wealth》(Morningstar)的分析框架:
 * 無形資產、轉換成本、網路效應、成本優勢、有效規模。這裡的強弱評語是本專案草稿的意見,
 * 與 Morningstar 的護城河評等無關,也不是它的評等。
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
export const MOAT_LEVELS: MoatLevel[] = ['強', '中', '弱', '無'];

export interface ProfileRef {
  title: string;
  url: string;
  /** 查詢日期 YYYY-MM-DD */
  accessed: string;
}

export interface CompanyProfile {
  code: string;
  /** 所屬集團(沒有就是 null) */
  group_name: string | null;
  /** 母公司或控股股東的說明 */
  parent: string | null;
  subsidiaries: { name: string; relation: string; note?: string; src?: number[] }[];
  industry_position: string;
  core_products: string;
  /** red_chain = true:該競爭者是中國大陸業者(含國營企業),畫面會標註「紅色供應鏈」;只說明業者背景,不是評價 */
  competitors: { name: string; code?: string | null; dimension: string; note?: string; red_chain?: boolean; src?: number[] }[];
  moat: { key: MoatKey; level: MoatLevel; reason: string; src?: number[] }[];
  moat_summary: string;
  sources: ProfileRef[];
}

const BANNED = ['買進', '賣出', '建議進場', '建議買', '建議賣', '加碼', '推薦', '目標價', '必漲', '穩賺'];

/** 檢查草稿是否符合格式與編輯規範;回傳錯誤清單(空陣列代表通過)。 */
export function validateProfile(raw: unknown): string[] {
  const errs: string[] = [];
  const p = raw as Partial<CompanyProfile> | null;
  if (!p || typeof p !== 'object') return ['不是物件'];
  const str = (v: unknown, min = 1) => typeof v === 'string' && v.trim().length >= min;

  if (!str(p.code) || !/^\d{4,6}$/.test(p.code!)) errs.push('code 需為 4–6 碼數字');
  if (p.group_name != null && !str(p.group_name)) errs.push('group_name 需為非空字串或 null');
  if (p.parent != null && !str(p.parent)) errs.push('parent 需為非空字串或 null');
  if (!str(p.industry_position, 15)) errs.push('industry_position 至少 15 字');
  if (!str(p.core_products, 10)) errs.push('core_products 至少 10 字');
  if (!str(p.moat_summary, 20)) errs.push('moat_summary 至少 20 字');

  const sources = Array.isArray(p.sources) ? p.sources : [];
  if (sources.length === 0) errs.push('至少要有 1 個來源');
  sources.forEach((s, i) => {
    if (!str(s?.title)) errs.push(`sources[${i}].title 缺少`);
    if (!str(s?.url) || !/^https:\/\//.test(s.url)) errs.push(`sources[${i}].url 需為 https 連結`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s?.accessed ?? '')) errs.push(`sources[${i}].accessed 需為 YYYY-MM-DD`);
  });
  const checkSrc = (label: string, src: number[] | undefined) => {
    for (const n of src ?? []) if (!Number.isInteger(n) || n < 0 || n >= sources.length) errs.push(`${label}.src 引用了不存在的來源 ${n}`);
  };

  if (!Array.isArray(p.subsidiaries)) errs.push('subsidiaries 需為陣列');
  else
    p.subsidiaries.forEach((s, i) => {
      if (!str(s?.name) || !str(s?.relation)) errs.push(`subsidiaries[${i}] 需有 name 與 relation`);
      checkSrc(`subsidiaries[${i}]`, s?.src);
    });

  if (!Array.isArray(p.competitors) || p.competitors.length === 0) errs.push('competitors 至少 1 筆');
  else
    p.competitors.forEach((c, i) => {
      if (!str(c?.name) || !str(c?.dimension)) errs.push(`competitors[${i}] 需有 name 與 dimension(競爭面向)`);
      if (c?.red_chain !== undefined && typeof c.red_chain !== 'boolean') errs.push(`competitors[${i}].red_chain 必須是 true 或 false`);
      checkSrc(`competitors[${i}]`, c?.src);
    });

  const moat = Array.isArray(p.moat) ? p.moat : [];
  const keys = moat.map((m) => m?.key);
  for (const s of MOAT_SOURCES) if (!keys.includes(s.key)) errs.push(`moat 缺少「${s.name}」`);
  if (new Set(keys).size !== keys.length) errs.push('moat 有重複的來源');
  moat.forEach((m, i) => {
    if (!MOAT_SOURCES.some((s) => s.key === m?.key)) errs.push(`moat[${i}].key 不合法`);
    if (!MOAT_LEVELS.includes(m?.level as MoatLevel)) errs.push(`moat[${i}].level 需為 強/中/弱/無`);
    if (!str(m?.reason, 15)) errs.push(`moat[${i}].reason 至少 15 字,要寫明理由`);
    checkSrc(`moat[${i}]`, m?.src);
  });

  const all = JSON.stringify(p);
  for (const w of BANNED) if (all.includes(w)) errs.push(`含不允許的用語「${w}」`);
  return errs;
}

/** 強弱的數值,用於排序或摘要。 */
export const moatScore = (l: MoatLevel) => ({ 強: 3, 中: 2, 弱: 1, 無: 0 })[l];
