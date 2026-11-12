import { fetchHeadlines } from './news';

/** 個股層要用到的「消息線索」:新聞標題(依關鍵字比對)與公司重大訊息(官方公告,依代號比對)。 */

const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; zys-ai/1.0)' };

interface Mops {
  code: string;
  name: string;
  date: string;
  subject: string;
  /** 官方公告的「說明」全文(開放資料有提供) */
  detail?: string;
}

async function getJson(url: string): Promise<Record<string, string>[]> {
  try {
    const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(10_000), next: { revalidate: 900 } });
    if (!res.ok) return [];
    const j = await res.json();
    return Array.isArray(j) ? j : [];
  } catch {
    return [];
  }
}

const rocToIso = (s: string) => (/^\d{7}$/.test(s) ? `${Number(s.slice(0, 3)) + 1911}-${s.slice(3, 5)}-${s.slice(5, 7)}` : s);
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, 120);

/** 上市與上櫃公司的最新重大訊息中,屬於指定代號的 */
export async function fetchAnnouncements(codes: string[]): Promise<Mops[]> {
  const want = new Set(codes);
  const [tse, otc] = await Promise.all([getJson('https://openapi.twse.com.tw/v1/opendata/t187ap04_L'), getJson('https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap04_O')]);
  const out: Mops[] = [];
  for (const r of tse) {
    const code = (r['公司代號'] ?? '').trim();
    if (want.has(code)) out.push({ code, name: r['公司名稱'] ?? '', date: rocToIso(r['發言日期'] ?? ''), subject: oneLine(r['主旨 '] ?? r['主旨'] ?? ''), detail: (r['說明'] ?? '').trim() });
  }
  for (const r of otc) {
    const code = (r['SecuritiesCompanyCode'] ?? '').trim();
    if (want.has(code)) out.push({ code, name: r['CompanyName'] ?? '', date: rocToIso(r['發言日期'] ?? ''), subject: oneLine(r['主旨'] ?? ''), detail: (r['說明'] ?? '').trim() });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);
}

const FEEDS = {
  udn: [
    { url: 'https://money.udn.com/rssfeed/news/1001/5591/5612?ch=money', tag: '經濟日報' },
    { url: 'https://money.udn.com/rssfeed/news/1001/5590/5607?ch=money', tag: '經濟日報' },
  ],
  ctee: [
    { url: 'https://www.ctee.com.tw/rss_web/livenews/stock', tag: '工商時報' },
    { url: 'https://www.ctee.com.tw/rss_web/livenews/finance', tag: '工商時報' },
    { url: 'https://www.ctee.com.tw/rss_web/livenews/industry', tag: '工商時報' },
  ],
};

/** 最新標題中,提到任一關鍵字(公司簡稱、代號、產業、同業名稱)的 */
export async function matchHeadlines(keywords: string[]): Promise<{ title: string; link: string; time: string; tag: string }[]> {
  const ks = keywords.map((k) => k.trim()).filter((k) => k.length >= 2);
  if (ks.length === 0) return [];
  const all = await fetchHeadlines([...FEEDS.udn, ...FEEDS.ctee], 80);
  return all.filter((h) => ks.some((k) => h.title.includes(k))).slice(0, 12);
}

export function formatClues(news: Awaited<ReturnType<typeof matchHeadlines>>, mops: Mops[]): string {
  const lines: string[] = [];
  lines.push('【新聞線索】(僅標題,來自經濟日報、工商時報最新訂閱源,涵蓋有限)');
  lines.push(...(news.length ? news.map((n) => `  - [${n.tag}] ${n.title}(${n.time.slice(0, 10)})`) : ['  - 沒有找到提到本檔或同業的標題']));
  lines.push('【公司重大訊息】(公開資訊觀測站,僅主旨,只含最近一個公布日)');
  lines.push(...(mops.length ? mops.map((m) => `  - ${m.name}(${m.code}) ${m.date}:${m.subject}`) : ['  - 沒有找到本檔或同業的公告']));
  return lines.join('\n');
}

/**
 * 官方事件(證交所與櫃買中心的公開資料):注意股票、處置股票,以及上市股的除權息預告。
 * 這些是交易面的事實(影響交易方式與籌碼),不是消息。查不到就明確寫「查無」,不讓 AI 自行補充。
 */
export async function fetchOfficialEvents(code: string): Promise<string> {
  const [notice, punish, exdiv, tNotice, tPunish] = await Promise.all([
    getJson('https://openapi.twse.com.tw/v1/announcement/notice'),
    getJson('https://openapi.twse.com.tw/v1/announcement/punish'),
    getJson('https://openapi.twse.com.tw/v1/exchangeReport/TWT48U_ALL'),
    getJson('https://www.tpex.org.tw/openapi/v1/tpex_trading_warning_information'),
    getJson('https://www.tpex.org.tw/openapi/v1/tpex_disposal_information'),
  ]);
  const out: string[] = [];
  for (const r of notice) if ((r['Code'] ?? '').trim() === code) out.push(`列為注意股票(${rocToIso(r['Date'] ?? '')}):${oneLine(r['TradingInfoForAttention'] ?? '')}(來源:證交所)`);
  for (const r of tNotice) if ((r['SecuritiesCompanyCode'] ?? '').trim() === code) out.push(`列為注意股票(${rocToIso(r['Date'] ?? '')}):${oneLine(r['TradingInformation'] ?? '')}(來源:櫃買中心)`);
  for (const r of punish) if ((r['Code'] ?? '').trim() === code) out.push(`列為處置股票:處置期間 ${r['DispositionPeriod'] ?? ''},原因 ${oneLine(r['ReasonsOfDisposition'] ?? '')},措施 ${oneLine(r['DispositionMeasures'] ?? '')}(來源:證交所)`);
  for (const r of tPunish) if ((r['SecuritiesCompanyCode'] ?? '').trim() === code) out.push(`列為處置股票:處置期間 ${r['DispositionPeriod'] ?? ''},原因 ${oneLine(r['DispositionReasons'] ?? '')}(來源:櫃買中心)`);
  for (const r of exdiv) {
    if ((r['Code'] ?? '').trim() !== code) continue;
    const kind = r['Exdividend'] ?? '';
    const parts = [r['CashDividend'] ? `現金股利 ${r['CashDividend']}` : '', r['StockDividendRatio'] ? `股票股利比率 ${r['StockDividendRatio']}` : ''].filter(Boolean).join('、');
    out.push(`除${kind || '權息'}預告:${rocToIso(r['Date'] ?? '')}${parts ? `(${parts})` : ''}(來源:證交所)`);
  }
  const head = '【官方事件(證交所、櫃買中心公開資料)】';
  return out.length ? `${head}\n${out.map((l) => `- ${l}`).join('\n')}` : `${head}\n目前查無本檔的注意股票、處置股票公告,也查無近期的除權息預告(上櫃股票的除權息預告本站尚未納入)。`;
}

export interface Report {
  title: string;
  source: string;
  date: string;
  link: string;
}

const xmlText = (s: string, t: string) => {
  const m = s.match(new RegExp(String.raw`<${t}[^>]*>([\s\S]*?)</${t}>`));
  return m ? m[1]!.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim() : '';
};

/**
 * 近期與這檔有關的外資、法人目標價與研究看法的媒體報導(只取標題與連結,內容由原媒體負責)。
 * 來源:Google 新聞搜尋(彙整各家媒體),公司名稱加「目標價」「外資」「法人」等關鍵字。
 */
export async function fetchReportHeadlines(name: string, code: string): Promise<Report[]> {
  return searchNews([`"${name}" 目標價`, `"${name}" 外資 報告`, `${code} ${name} 法人 看法`], name, code, 120, 8);
}

/** 一般媒體對這檔的近期報導(標題與連結) */
export async function fetchMediaHeadlines(name: string, code: string): Promise<Report[]> {
  return searchNews([`"${name}" 股價`, `"${name}" 營收 財報`, `"${name}" 新聞`], name, code, 30, 12);
}

async function searchNews(queries: string[], name: string, code: string, days: number, limit: number): Promise<Report[]> {
  const lists = await Promise.all(
    queries.map(async (q) => {
      try {
        const res = await fetch(`https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=zh-TW&gl=TW&ceid=TW:zh-Hant`, { headers: UA, signal: AbortSignal.timeout(10_000), next: { revalidate: 1800 } });
        if (!res.ok) return [];
        const xml = await res.text();
        return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
          const t = xmlText(m[1]!, 'title');
          const source = xmlText(m[1]!, 'source');
          const d = new Date(xmlText(m[1]!, 'pubDate'));
          return { title: source && t.endsWith(` - ${source}`) ? t.slice(0, -(source.length + 3)) : t, source, date: Number.isNaN(d.getTime()) ? '' : new Date(d.getTime() + 8 * 3600_000).toISOString().slice(0, 10), link: xmlText(m[1]!, 'link') };
        });
      } catch {
        return [];
      }
    }),
  );
  const seen = new Set<string>();
  const cutoff = new Date(Date.now() + 8 * 3600_000 - days * 86_400_000).toISOString().slice(0, 10);
  return lists
    .flat()
    .filter((r) => r.title && r.link && r.date >= cutoff && (r.title.includes(name) || r.title.includes(code)))
    // 排除權證(例如「嘉澤凱基61購01」)與外國上市的同名公司(例如「…(601619.SH)」)
    .filter((r) => !/權證|認購|認售|\d{1,2}[購售]\d{2}|凱基\d|\.(SH|SZ|HK|SS)\b/.test(r.title))
    .filter((r) => (seen.has(r.title) ? false : (seen.add(r.title), true)))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, limit);
}

/** 個股的交易狀態:是否被列為注意股票或處置股票(證交所、櫃買中心公開資料),處置要有結束日期 */
export interface TradingStatus {
  notice: { date: string; text: string } | null;
  punish: { start: string; end: string; reason: string; measure: string } | null;
}

const toIsoDate = (s: string): string => {
  const t = s.trim();
  if (/^\d{3}\/\d{2}\/\d{2}$/.test(t)) return `${Number(t.slice(0, 3)) + 1911}-${t.slice(4, 6)}-${t.slice(7, 9)}`;
  if (/^\d{7}$/.test(t)) return `${Number(t.slice(0, 3)) + 1911}-${t.slice(3, 5)}-${t.slice(5, 7)}`;
  return '';
};
/** 「115/10/20～115/10/27」或「1151023~1151103」→ 開始與結束日期 */
function parsePeriod(p: string): { start: string; end: string } | null {
  const parts = p.split(/[～~]/).map((x) => toIsoDate(x));
  return parts.length === 2 && parts[0] && parts[1] ? { start: parts[0], end: parts[1] } : null;
}

export async function fetchTradingStatus(code: string): Promise<TradingStatus> {
  const [notice, punish, tNotice, tPunish] = await Promise.all([
    getJson('https://openapi.twse.com.tw/v1/announcement/notice'),
    getJson('https://openapi.twse.com.tw/v1/announcement/punish'),
    getJson('https://www.tpex.org.tw/openapi/v1/tpex_trading_warning_information'),
    getJson('https://www.tpex.org.tw/openapi/v1/tpex_disposal_information'),
  ]);
  const out: TradingStatus = { notice: null, punish: null };
  for (const r of notice) if ((r['Code'] ?? '').trim() === code) out.notice = { date: toIsoDate(r['Date'] ?? ''), text: oneLine(r['TradingInfoForAttention'] ?? '') };
  for (const r of tNotice) if (!out.notice && (r['SecuritiesCompanyCode'] ?? '').trim() === code) out.notice = { date: toIsoDate(r['Date'] ?? ''), text: oneLine(r['TradingInformation'] ?? '') };
  for (const r of punish) {
    if ((r['Code'] ?? '').trim() !== code) continue;
    const p = parsePeriod(r['DispositionPeriod'] ?? '');
    if (p) out.punish = { ...p, reason: oneLine(r['ReasonsOfDisposition'] ?? ''), measure: oneLine(r['DispositionMeasures'] ?? '') };
  }
  for (const r of tPunish) {
    if (out.punish || (r['SecuritiesCompanyCode'] ?? '').trim() !== code) continue;
    const p = parsePeriod(r['DispositionPeriod'] ?? '');
    if (p) out.punish = { ...p, reason: oneLine(r['DispositionReasons'] ?? ''), measure: '' };
  }
  return out;
}
