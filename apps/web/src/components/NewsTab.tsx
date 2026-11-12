'use client';

import { useEffect, useState } from 'react';
import { fmtYmd } from '@/lib/format';

interface Item {
  title: string;
  source: string;
  date: string;
  link: string;
}
interface Announcement {
  code: string;
  name: string;
  date: string;
  subject: string;
  detail?: string;
}
interface Data {
  announcements: Announcement[];
  media: Item[];
  reports: Item[];
}

function List({ items, empty }: { items: Item[]; empty: string }) {
  if (items.length === 0) return <p className="text-[15px] leading-7 text-ink-soft">{empty}</p>;
  return (
    <ul className="divide-y divide-line/60 rounded-md border border-line/70">
      {items.map((r) => (
        <li key={r.link} className="px-4 py-2.5 text-[15px] leading-7">
          <a href={r.link} target="_blank" rel="noopener noreferrer" className="font-medium text-brand hover:underline">
            {r.title}
          </a>
          <span className="ml-2 whitespace-nowrap text-[13px] text-ink-faint">({r.source},{fmtYmd(r.date)})</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * 個股新聞分頁:公司重大訊息(官方公告)、媒體報導、外資與法人目標價報導。
 * 只整理標題與連結,點開會前往原網站;內容與觀點由原發布者負責。
 */
export function NewsTab({ code, name }: { code: string; name: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setData(null);
    void fetch(`/api/stock-news?code=${encodeURIComponent(code)}&name=${encodeURIComponent(name)}`)
      .then(async (r) => {
        if (!r.ok) throw new Error(`讀取失敗(${r.status})`);
        return (await r.json()) as Data;
      })
      .then((d) => alive && setData(d))
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [code, name]);

  if (error) return <div className="card p-5 text-sm text-amber-700">新聞載入失敗:{error}</div>;
  if (!data) return <div className="card h-64 skeleton" />;
  return (
    <div className="space-y-4">
      <section className="card space-y-3 p-5 sm:p-6">
        <h2 className="text-xl font-bold">公司重大訊息</h2>
        {data.announcements.length === 0 ? (
          <p className="text-[15px] leading-7 text-ink-soft">最近一個公布日沒有 {name} 的重大訊息。</p>
        ) : (
          <ul className="divide-y divide-line/60 rounded-md border border-line/70">
            {data.announcements.map((a, i) => (
              <li key={i} className="px-4 py-2.5 text-[15px] leading-7">
                {a.detail ? (
                  <details>
                    <summary className="cursor-pointer font-medium text-brand hover:underline">
                      {a.subject}
                      <span className="ml-2 whitespace-nowrap text-[13px] font-normal text-ink-faint">(公開資訊觀測站,{fmtYmd(a.date)})，點開看公告全文</span>
                    </summary>
                    <p className="mt-2 whitespace-pre-wrap rounded-md bg-paper px-3 py-2 text-[14px] leading-6 text-ink-soft">{a.detail}</p>
                  </details>
                ) : (
                  <>
                    {a.subject}
                    <span className="ml-2 whitespace-nowrap text-[13px] text-ink-faint">(公開資訊觀測站,{fmtYmd(a.date)})</span>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="text-[13px] leading-5 text-ink-faint">官方公告,來源為證交所與櫃買中心公開資料,只含最近一個公布日,點標題可展開公告全文；歷史公告請到<a href="https://mops.twse.com.tw/mops/#/web/t05sr01_1" target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">公開資訊觀測站</a>查詢。</p>
      </section>

      <section className="card space-y-3 p-5 sm:p-6">
        <h2 className="text-xl font-bold">媒體報導</h2>
        <List items={data.media} empty={`近 30 天沒有找到 ${name} 的媒體報導。`} />
      </section>

      <section className="card space-y-3 p-5 sm:p-6">
        <h2 className="text-xl font-bold">外資與法人目標價報導</h2>
        <List items={data.reports} empty={`近 4 個月沒有找到提到 ${name} 目標價或法人看法的報導。`} />
      </section>

      <p className="text-[13px] leading-5 text-ink-faint">
        媒體報導與目標價報導來自 Google 新聞彙整各家媒體(搜尋公司名稱與關鍵字),以及經濟日報、工商時報的訂閱源,不保證完整;只整理標題與連結,內容與觀點由原發布者負責,不代表本站立場,也不構成投資建議。外資與法人的研究報告全文為付費或客戶專屬資料,本站取得不到。
      </p>
    </div>
  );
}
