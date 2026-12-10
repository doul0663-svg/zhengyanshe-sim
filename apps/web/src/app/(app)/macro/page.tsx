'use client';

import { useEffect, useState } from 'react';
import { TaiwanMarket } from '@/components/TaiwanMarket';
import { OilMarket } from '@/components/OilMarket';
import { GoldMarket } from '@/components/GoldMarket';
import { UsMarket } from '@/components/UsMarket';
import { FOLD_ALL_EVENT, FOLD_OPEN_EVENT } from '@/components/DataCard';

type Tab = 'tw' | 'us' | 'oil' | 'gold';
const TABS: { key: Tab; label: string }[] = [
  { key: 'tw', label: '台股' },
  { key: 'us', label: '美國' },
  { key: 'oil', label: '原油' },
  { key: 'gold', label: '黃金' },
];
const isTab = (v: string | null): v is Tab => TABS.some((t) => t.key === v);
const STORE = 'zys-macro-tab';

/** 各分頁的快速跳轉標籤:[顯示文字, 卡片代號] */
const JUMPS: Record<Tab, [string, string][]> = {
  tw: [['熱力圖', 'heat'], ['台指期', 'fut'], ['選擇權', 'pcr'], ['法人期貨', 'inst'], ['外資動向', 'flows'], ['匯率', 'fx']],
  us: [['美股指數', 'us-idx'], ['相對表現', 'us-rel'], ['公債殖利率', 'treasury'], ['經濟數據', 'econ']],
  oil: [],
  gold: [],
};
/** 收合的卡由卡片自己展開並捲過去;不是可折疊的區塊就直接捲過去 */
function jump(id: string) {
  const el = document.getElementById(id);
  if (el?.dataset.fold) window.dispatchEvent(new CustomEvent(FOLD_OPEN_EVENT, { detail: id }));
  else el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export default function MacroPage() {
  const [tab, setTab] = useState<Tab>('tw');
  const [round, setRound] = useState(0);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);

  // 記住上次看的分頁(讀不到就用預設,不影響功能)
  useEffect(() => {
    try {
      const v = localStorage.getItem(STORE);
      if (isTab(v)) setTab(v);
    } catch {}
    // 從「學習」等頁面連過來時,網址的 ?tab= 優先(例如 /macro?tab=us 直接看美國)
    const q = new URLSearchParams(window.location.search).get('tab');
    if (isTab(q)) setTab(q);
  }, []);
  const pick = (t: Tab) => {
    setTab(t);
    try {
      localStorage.setItem(STORE, t);
    } catch {}
  };
  // 重新讀取資料庫:各區塊重新載入,看有沒有新資料(不會叫來源重抓,抓取由系統在來源公布後自動進行)
  const refresh = () => {
    setRound((n) => n + 1);
    setCheckedAt(new Date().toLocaleTimeString('zh-TW', { timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', hour12: false }));
  };

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">總體經濟</h1>
          <button onClick={refresh} className="btn-ghost !min-h-10 whitespace-nowrap">
            更新資料
          </button>
        </div>
        {/* 手機:分頁等寬排滿一列;≥sm:靠左的切換鈕群 */}
        <div className="segmented flex w-full sm:inline-flex sm:w-auto" role="tablist" aria-label="市場">
          {TABS.map((t) => (
            <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => pick(t.key)} className="flex-1 whitespace-nowrap sm:flex-none sm:px-7">
              {t.label}
            </button>
          ))}
        </div>
        {/* 跳轉標籤:點一下跳到那張卡(收合的會自動展開) */}
        {JUMPS[tab].length > 0 && (
          <nav className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" aria-label="快速跳轉">
            {JUMPS[tab].map(([label, id]) => (
              <button key={id} type="button" onClick={() => jump(id)} className="chip-info shrink-0 whitespace-nowrap hover:bg-brand/20">
                {label}
              </button>
            ))}
          </nav>
        )}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <details className="text-caption text-ink-mute">
            <summary className="cursor-pointer select-none">資料說明{checkedAt ? ` · ${checkedAt} 已重新讀取` : ''}</summary>
            <p className="mt-1 leading-5">卡片上的「資料日」是最新一筆的日期；標示「尚未更新」代表來源還沒公布，系統會在公布後自動抓取。收合的卡片點標題列就會展開，圖表到展開時才載入。</p>
          </details>
          <div className="flex gap-4 text-body-sm font-medium text-brand [&>button:hover]:underline [&>button]:underline-offset-4">
            <button type="button" onClick={() => window.dispatchEvent(new CustomEvent(FOLD_ALL_EVENT, { detail: true }))}>
              全部展開
            </button>
            <button type="button" onClick={() => window.dispatchEvent(new CustomEvent(FOLD_ALL_EVENT, { detail: false }))}>
              全部收合
            </button>
          </div>
        </div>
      </div>

      {tab === 'tw' ? (
        <TaiwanMarket key={`tw${round}`} />
      ) : tab === 'us' ? (
        <UsMarket key={`us${round}`} />
      ) : tab === 'oil' ? (
        <OilMarket key={`oil${round}`} />
      ) : (
        <GoldMarket key={`gold${round}`} />
      )}
    </div>
  );
}
