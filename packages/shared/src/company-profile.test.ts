import { describe, expect, it } from 'vitest';
import { MOAT_SOURCES, moatScore, validateProfile, type CompanyProfile } from './company-profile';

const good = (): CompanyProfile => ({
  code: '2330',
  group_name: null,
  parent: '無母公司;最大單一股東為花旗託管 ADR 專戶(20.49%,2025-12-17)。',
  subsidiaries: [{ name: '日本先進半導體製造(JASM)', relation: '持股 73%', src: [0] }],
  industry_position: '全球晶圓代工市占率居首,依資料 2025 年約 40%。',
  core_products: '專業積體電路製造服務(晶圓代工)與先進封裝。',
  competitors: [{ name: 'Samsung Foundry', dimension: '先進製程晶圓代工', note: '兩者在 3 奈米以下製程直接競爭', src: [0] }],
  moat: MOAT_SOURCES.map((s) => ({ key: s.key, level: '中' as const, reason: `這是針對${s.name}寫的至少十五個字的理由說明。`, src: [0] })),
  moat_summary: '在先進製程具有技術領先與客戶綁定,但仍面臨資本支出壓力與地緣風險。',
  sources: [{ title: '台灣積體電路製造 - 維基百科', url: 'https://zh.wikipedia.org/wiki/台灣積體電路製造', accessed: '2026-10-18' }],
});

describe('validateProfile', () => {
  it('完整且附來源的草稿通過', () => {
    expect(validateProfile(good())).toEqual([]);
  });
  it('不是物件', () => {
    expect(validateProfile(null)).toEqual(['不是物件']);
  });
  it('沒有來源 → 不通過', () => {
    expect(validateProfile({ ...good(), sources: [] })).toContain('至少要有 1 個來源');
  });
  it('來源連結必須是 https、日期格式正確', () => {
    const p = good();
    p.sources[0]!.url = 'http://x.com';
    p.sources[0]!.accessed = '2026/10/18';
    const e = validateProfile(p);
    expect(e.some((x) => x.includes('url'))).toBe(true);
    expect(e.some((x) => x.includes('accessed'))).toBe(true);
  });
  it('引用不存在的來源編號 → 不通過', () => {
    const p = good();
    p.competitors[0]!.src = [5];
    expect(validateProfile(p).some((x) => x.includes('不存在的來源'))).toBe(true);
  });
  it('護城河必須涵蓋五種來源、不能重複、強弱要合法、理由要夠長', () => {
    const p = good();
    p.moat = p.moat.slice(0, 4);
    expect(validateProfile(p).some((x) => x.includes('缺少'))).toBe(true);
    const q = good();
    q.moat[1] = { ...q.moat[0]! };
    expect(validateProfile(q).some((x) => x.includes('重複') || x.includes('缺少'))).toBe(true);
    const r = good();
    (r.moat[0] as { level: string }).level = '超強';
    expect(validateProfile(r).some((x) => x.includes('level'))).toBe(true);
    const t = good();
    t.moat[0]!.reason = '太短';
    expect(validateProfile(t).some((x) => x.includes('reason'))).toBe(true);
  });
  it('至少要有一個競爭者,且要寫競爭面向', () => {
    expect(validateProfile({ ...good(), competitors: [] })).toContain('competitors 至少 1 筆');
    const p = good();
    p.competitors[0]!.dimension = '';
    expect(validateProfile(p).some((x) => x.includes('dimension'))).toBe(true);
  });
  it('紅色供應鏈標註:true/false 都可以,其他型別(例如字串)不行', () => {
    const p = good();
    p.competitors[0]!.red_chain = true;
    expect(validateProfile(p)).toEqual([]);
    p.competitors[0]!.red_chain = false;
    expect(validateProfile(p)).toEqual([]);
    (p.competitors[0] as unknown as { red_chain: unknown }).red_chain = 'yes';
    expect(validateProfile(p).some((x) => x.includes('red_chain'))).toBe(true);
  });
  it('不允許指令式買賣用語或「推薦」', () => {
    const p = good();
    p.moat_summary = '護城河很深,建議買進並長期持有,這個說明本身夠長。';
    expect(validateProfile(p).some((x) => x.includes('建議買'))).toBe(true);
    const q = good();
    q.industry_position = '全球晶圓代工龍頭,強力推薦給所有投資人參考使用。';
    expect(validateProfile(q).some((x) => x.includes('推薦'))).toBe(true);
  });
  it('集團可為 null,但不可是空字串', () => {
    expect(validateProfile({ ...good(), group_name: null })).toEqual([]);
    expect(validateProfile({ ...good(), group_name: '' })).toContain('group_name 需為非空字串或 null');
  });
  it('code 格式', () => {
    expect(validateProfile({ ...good(), code: 'ABC' })).toContain('code 需為 4–6 碼數字');
  });
});

describe('moatScore / MOAT_SOURCES', () => {
  it('強弱排序', () => {
    expect(moatScore('強')).toBeGreaterThan(moatScore('中'));
    expect(moatScore('弱')).toBeGreaterThan(moatScore('無'));
  });
  it('五種來源', () => {
    expect(MOAT_SOURCES.map((s) => s.name)).toEqual(['無形資產', '轉換成本', '網路效應', '成本優勢', '有效規模']);
  });
});
