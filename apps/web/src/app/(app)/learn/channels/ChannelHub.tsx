'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { fmtYmd } from '@/lib/format';

/**
 * 影片教學：推薦頻道轉運站。只放連結和簡介，同學點進去自己看。
 * 收錄原則：觀念清楚、有自己的分析邏輯、講財經基礎知識；
 * 不收報明牌、帶單、叫賣的投顧節目，也不收只追新聞熱度、沒有自己見解的節目。
 * 頭像存在 public/channels/（2026 12/12 從各頻道抓下來）。點過的頻道記在這台裝置，卡片會標「看過」。
 */

type CatId = 'basic' | 'ta' | 'macro' | 'us' | 'value' | 'long';
type Channel = {
  id: string;
  name: string;
  url: string;
  cat: CatId;
  desc: string;
  lang: '中文' | '英文';
  /** 新手推薦先看 */
  pick?: boolean;
  /** 有付費內容時的說明 */
  paid?: string;
};

const CATS: { id: CatId; label: string; icon: string; intro: string }[] = [
  { id: 'basic', label: '財經入門', icon: '📘', intro: '還不熟悉經濟和金融名詞時，從這裡開始。' },
  { id: 'ta', label: '技術分析', icon: '📈', intro: '看懂 K 線與指標。技術分析是判斷機率的工具，不是預言。' },
  { id: 'macro', label: '總體經濟', icon: '🌏', intro: '利率、景氣循環、資金流向，影響整個股市的大方向。' },
  { id: 'us', label: '美股與國際', icon: '🗽', intro: '美國股市與國際金融市場。' },
  { id: 'value', label: '估值與基本面', icon: '🧮', intro: '用財報和合理假設估算一家公司值多少錢。' },
  { id: 'long', label: '長期投資', icon: '🌱', intro: '資產配置、長期紀律，以及怎麼避開常見的投資陷阱。' },
];

const CHANNELS: Channel[] = [
  { id: 'xiaolin', cat: 'basic', name: '小Lin說', url: 'https://www.youtube.com/@xiao_lin_shuo', lang: '中文', pick: true, desc: '用圖解和故事講通膨、央行、泡沫、金融危機等事件的來龍去脈，把複雜的事講得簡單（簡體字幕）。' },
  { id: 'plainbagel', cat: 'basic', name: 'The Plain Bagel', url: 'https://www.youtube.com/@ThePlainBagel', lang: '英文', desc: '前投資分析師講投資基本觀念、常見誤解，以及金融新聞背後的原理。' },
  { id: 'khan', cat: 'basic', name: 'Khan Academy 可汗學院', url: 'https://www.youtube.com/@KhanAcademy', lang: '英文', desc: '免費的經濟學與金融基礎課：利率、債券、股票、通膨，一堂一個觀念。' },

  { id: 'learningpa', cat: 'ta', name: '學吧（LearningPa）', url: 'https://www.youtube.com/@LearningPa', lang: '中文', pick: true, desc: '用圖解從零講 K 棒、均線、趨勢與常見指標，一支影片一個觀念，適合入門。' },
  { id: 'roo', cat: 'ta', name: '袋鼠金融', url: 'https://www.youtube.com/@roo.cash_taiwan', lang: '中文', desc: '知識型財經節目，有技術分析系列（KD、均線、型態、量價關係），用對談把觀念講清楚；部分集數與券商合作。' },
  { id: 'linying', cat: 'ta', name: '走圖小天后－林穎', url: 'https://www.youtube.com/@%E8%B5%B0%E5%9C%96%E5%B0%8F%E5%A4%A9%E5%90%8E-%E6%9E%97%E7%A9%8E', lang: '中文', desc: '師承朱家泓，用實際走圖講 K 線、均線、支撐壓力與轉折，示範怎麼一步步判斷趨勢。', paid: '教學影片免費；另有開設付費課程' },
  { id: 'stockcharts', cat: 'ta', name: 'StockCharts TV', url: 'https://www.youtube.com/@StockChartsTV', lang: '英文', desc: '專做圖表與技術分析教學的頻道；新手可以從「Sarah at StockCharts」系列開始。' },

  { id: 'yutinghao', cat: 'macro', name: '游庭皓的財經皓角', url: 'https://www.youtube.com/@yutinghaofinance', lang: '中文', pick: true, desc: '以總體經濟和景氣循環為主，解讀美國經濟數據與利率走向，較少談個股。' },
  { id: 'mowang', cat: 'macro', name: '摩王想兩下', url: 'https://www.youtube.com/@TheSecond-LevelRoom', lang: '中文', desc: '王鴻嬪（曾任 JPMorgan、Morgan Stanley 主管）拆解資本市場、退休金與主權基金等「大錢」怎麼影響市場。' },
  { id: 'yangshihkuang', cat: 'macro', name: '楊世光在金錢爆', url: 'https://www.youtube.com/@57watcher', lang: '中文', desc: '每日全球經濟與市場分析，談利率、匯率、債券殖利率與資金輪動，邏輯清楚。', paid: '近期多集為「會員專屬」，需付費加入頻道會員' },
  { id: 'macromicro', cat: 'macro', name: '財經M平方 MacroMicro', url: 'https://www.youtube.com/channel/UC6LU7FUBvbFCh_cQasrHZ_Q', lang: '中文', desc: '用數據和圖表看總經與產業趨勢，適合練習「看數據說話」。', paid: '影片免費；網站部分圖表與功能需付費會員' },

  { id: 'jenny', cat: 'us', name: '財女珍妮（JC財經觀點）', url: 'https://www.youtube.com/@jcinsight%E8%B2%A1%E5%A5%B3%E7%8F%8D%E5%A6%AE', lang: '中文', desc: '《美股投資學》作者，講美股開戶、財報三大表、選股與停損停利觀念，適合想開始了解美股的人。', paid: '影片免費；另有付費課程，以官方說明為準' },
  { id: 'pboyle', cat: 'us', name: 'Patrick Boyle', url: 'https://www.youtube.com/@PBoyle', lang: '英文', desc: '前避險基金經理、大學金融講師，用冷靜幽默的方式解析華爾街新聞與市場結構。' },

  { id: 'damodaran', cat: 'value', name: 'Aswath Damodaran', url: 'https://www.youtube.com/channel/UCLvnJL8htRR1T9cbSccaoVw', lang: '英文', pick: true, desc: '紐約大學（NYU）教授，被稱為「估值教父」。完整公開估值、公司理財、投資哲學等大學課程。' },

  { id: 'upright', cat: 'long', name: '又上財經學院（闕又上）', url: 'https://www.youtube.com/@upright-tw', lang: '中文', desc: '闕又上講全方位理財規劃與長期投資紀律（阿甘投資法），內容涵蓋投資、保險、退休規劃。' },
  { id: 'benfelix', cat: 'long', name: 'Ben Felix', url: 'https://www.youtube.com/@BenFelixCSI', lang: '英文', desc: '以學術研究為根據談指數投資、因子投資與資產配置，每個說法都附研究出處。' },
];

const SEEN_KEY = 'zys-channels-seen';
type Seen = Record<string, string>; // 頻道 id → 最後點開的日期(YYYY-MM-DD)

function useSeen() {
  const [seen, setSeen] = useState<Seen>({});
  useEffect(() => {
    try {
      setSeen(JSON.parse(localStorage.getItem(SEEN_KEY) || '{}') as Seen);
    } catch {
      /* 無痕模式等情況:不記錄 */
    }
  }, []);
  const save = (next: Seen) => {
    setSeen(next);
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify(next));
    } catch {
      /* 不影響使用 */
    }
  };
  const mark = (id: string) => save({ ...seen, [id]: new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' }) });
  const unmark = (id: string) => {
    const next = { ...seen };
    delete next[id];
    save(next);
  };
  return { seen, mark, unmark };
}

export function ChannelHub() {
  const [cat, setCat] = useState<CatId | 'all'>('all');
  const { seen, mark, unmark } = useSeen();
  const seenCount = CHANNELS.filter((c) => seen[c.id]).length;
  const cats = useMemo(() => CATS.filter((c) => cat === 'all' || c.id === cat), [cat]);

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <p className="text-body-sm">
          <Link href="/learn" className="text-brand hover:underline">← 回學習</Link>
        </p>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h1 className="text-h1">影片教學</h1>
          <p className="num text-body-sm text-ink-mute">已看過 {seenCount}／{CHANNELS.length} 個頻道</p>
        </div>
        <p className="max-w-[46rem] text-body text-ink-soft">
          精選觀念清楚、有自己分析邏輯的頻道；不收報明牌、帶單，也不收只追新聞熱度的節目。點頻道會在新分頁打開，這台裝置會記住你看過哪些。
        </p>
      </header>

      {/* 分類篩選:一次只看一類,不會眼花 */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="頻道分類">
        {[{ id: 'all' as const, label: '全部', icon: '✨' }, ...CATS].map((c) => {
          const n = c.id === 'all' ? CHANNELS.length : CHANNELS.filter((x) => x.cat === c.id).length;
          const on = cat === c.id;
          return (
            <button
              key={c.id}
              role="tab"
              aria-selected={on}
              onClick={() => setCat(c.id)}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-body-sm ${on ? 'border-brand bg-brand text-white' : 'border-line bg-surface text-ink-soft hover:border-line-strong'}`}
            >
              <span aria-hidden="true">{c.icon}</span>
              {c.label}
              <span className={`num text-caption ${on ? 'text-white/80' : 'text-ink-mute'}`}>{n}</span>
            </button>
          );
        })}
      </div>

      {cats.map((g) => (
        <section key={g.id} className="space-y-2">
          <div className="flex items-baseline gap-2">
            <h2 className="text-h2">
              <span aria-hidden="true" className="mr-1.5">{g.icon}</span>
              {g.label}
            </h2>
            <p className="text-body-sm text-ink-mute">{g.intro}</p>
          </div>
          <ul className="card-grid grid grid-cols-1 gap-3 lg:grid-cols-2">
            {CHANNELS.filter((c) => c.cat === g.id).map((c) => {
              const when = seen[c.id];
              return (
                <li key={c.id} className={`card flex gap-3 p-4 ${when ? 'bg-paper/60' : ''}`}>
                  <a href={c.url} target="_blank" rel="noopener noreferrer" onClick={() => mark(c.id)} className="relative shrink-0 self-start" aria-label={`打開 ${c.name} 的 YouTube 頻道`}>
                    <Image src={`/channels/${c.id}.jpg`} alt="" width={64} height={64} className={`h-14 w-14 rounded-full border border-line object-cover sm:h-16 sm:w-16 ${when ? 'opacity-70' : ''}`} />
                    {when && (
                      <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-surface bg-down text-caption font-bold text-white" aria-hidden="true">
                        ✓
                      </span>
                    )}
                  </a>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <a href={c.url} target="_blank" rel="noopener noreferrer" onClick={() => mark(c.id)} className="font-serif text-base font-bold text-brand hover:underline">
                        {c.name} ↗
                      </a>
                      {c.pick && <span className="chip bg-brand-soft text-brand">新手先看</span>}
                      <span className="chip">{c.lang}</span>
                      {c.paid && <span className="chip bg-warn-soft text-warn">部分付費</span>}
                    </div>
                    <p className="text-body-sm leading-6 text-ink-soft">{c.desc}</p>
                    {c.paid && <p className="text-caption text-warn">付費說明：{c.paid}</p>}
                    {when && (
                      <p className="text-caption text-ink-mute">
                        <span className="font-medium text-down">✓ 看過</span>（最後點開 {fmtYmd(when)}）
                        <button onClick={() => unmark(c.id)} className="ml-2 text-brand hover:underline">
                          改成沒看過
                        </button>
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <p className="text-caption leading-5 text-ink-mute">
        頻道內容是創作者的個人觀點，不是本站的投資建議。看到「保證獲利」「跟著買」「加入群組帶單」這類說法，請直接離開。英文頻道大多有自動字幕，可以在 YouTube 設定裡開啟中文翻譯。「看過」只記在這台裝置的瀏覽器。
      </p>
    </div>
  );
}
