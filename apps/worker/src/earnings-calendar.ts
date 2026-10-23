import { etToUtcIso } from '@zys/shared';
import { db } from './db';

/**
 * 美國科技大廠財報日期 → macro_events(event_key 以 earn: 開頭,數據行事曆讀取)。
 * 來源:Nasdaq 財報日曆(資料來自第三方,非官方;公司隨時可能更改日期,以公司公告為準)。這個檔案是唯一接觸該來源的地方。
 * 每次先清掉未來的 earn: 事件再重新寫入,所以日期被更改、或公司改期都會跟著更新。
 */
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 追蹤的公司:代號 → 中文名、重要性(3 = 七大權值科技股) */
const TRACKED: Record<string, { name: string; importance: number }> = {
  AAPL: { name: '蘋果', importance: 3 },
  MSFT: { name: '微軟', importance: 3 },
  GOOGL: { name: 'Alphabet(谷歌)', importance: 3 },
  AMZN: { name: '亞馬遜', importance: 3 },
  META: { name: 'Meta', importance: 3 },
  NVDA: { name: '輝達', importance: 3 },
  TSLA: { name: '特斯拉', importance: 3 },
  AVGO: { name: '博通', importance: 2 },
  AMD: { name: '超微', importance: 2 },
  INTC: { name: '英特爾', importance: 2 },
  MU: { name: '美光', importance: 2 },
  QCOM: { name: '高通', importance: 2 },
  ORCL: { name: '甲骨文', importance: 2 },
  NFLX: { name: '網飛', importance: 2 },
  CRM: { name: 'Salesforce', importance: 2 },
  CSCO: { name: '思科', importance: 2 },
  AMAT: { name: '應用材料', importance: 2 },
  LRCX: { name: '科林研發', importance: 2 },
  KLAC: { name: '科磊', importance: 2 },
  SMCI: { name: '美超微', importance: 2 },
  DELL: { name: '戴爾', importance: 2 },
  ARM: { name: 'Arm', importance: 2 },
  PLTR: { name: 'Palantir', importance: 2 },
  TSM: { name: '台積電(美國存託憑證)', importance: 2 },
  ASML: { name: '艾司摩爾', importance: 2 },
  SPCX: { name: 'SpaceX', importance: 3 },
};
const SESSION: Record<string, { text: string; et: string }> = {
  'time-pre-market': { text: '盤前', et: '08:00' },
  'time-after-hours': { text: '盤後', et: '16:30' },
};

interface NasdaqRow {
  symbol: string;
  time?: string;
  fiscalQuarterEnding?: string;
}

async function fetchDay(date: string): Promise<NasdaqRow[]> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(`https://api.nasdaq.com/api/calendar/earnings?date=${date}`, {
        headers: { 'User-Agent': UA, Accept: 'application/json, text/plain, */*', Origin: 'https://www.nasdaq.com', Referer: 'https://www.nasdaq.com/' },
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const j = (await res.json()) as { data?: { rows?: NasdaqRow[] | null } };
      return j.data?.rows ?? [];
    } catch (e) {
      if (attempt === 2) throw e;
      await sleep(2000 * 2 ** attempt);
    }
  }
  return [];
}

/** 掃描過去 14 天到未來 days 天(只掃平日),寫入追蹤名單內公司的財報日期。回傳寫入筆數。 */
export async function runEarningsCalendar(days = 60, now = new Date()): Promise<{ events: number }> {
  const out: { event_key: string; title: string; release_at: string; importance: number; source: string }[] = [];
  let failures = 0;
  // 往前多掃 14 天:剛公布完的財報也要留在行事曆上(往後才查的人才看得到)
  for (let i = -14; i <= days; i++) {
    const d = new Date(now.getTime() + i * 86_400_000);
    const wd = d.getUTCDay();
    if (wd === 0 || wd === 6) continue;
    const date = d.toISOString().slice(0, 10);
    try {
      for (const r of await fetchDay(date)) {
        const t = TRACKED[r.symbol];
        if (!t) continue;
        const s = SESSION[r.time ?? ''];
        out.push({
          event_key: `earn:${r.symbol}:${date}`,
          title: `${t.name}(${r.symbol})財報${s ? `(${s.text})` : '(時間未定)'}`,
          release_at: etToUtcIso(date, s?.et ?? '12:00'),
          importance: t.importance,
          source: 'Nasdaq 財報日曆(第三方,非官方;日期可能更改,以公司公告為準)',
        });
      }
    } catch {
      failures++;
    }
    await sleep(800);
  }
  if (out.length === 0 || failures > days / 3) throw new Error(`財報日曆只取得 ${out.length} 筆、失敗 ${failures} 天(來源可能改了或擋了連線)`);
  // GOOG 與 GOOGL 是同一家公司,只留一筆;其餘去重
  const seen = new Set<string>();
  const rows = out.filter((r) => (seen.has(r.event_key) ? false : (seen.add(r.event_key), true)));
  // 先清掉未來的舊財報事件,再寫入最新的(日期更改時舊的才會消失)
  const del = await db.from('macro_events').delete().like('event_key', 'earn:%').gte('release_at', now.toISOString());
  if (del.error) throw new Error(`清除舊財報事件失敗: ${del.error.message}`);
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await db.from('macro_events').upsert(rows.slice(i, i + 200), { onConflict: 'event_key,release_at' });
    if (error) throw new Error(`財報事件寫入失敗: ${error.message}`);
  }
  return { events: rows.length };
}
