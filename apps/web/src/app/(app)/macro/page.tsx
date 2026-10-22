'use client';

import { useEffect, useState } from 'react';
import { TaiwanMarket } from '@/components/TaiwanMarket';
import { OilMarket } from '@/components/OilMarket';
import { UsMarket } from '@/components/UsMarket';

type Tab = 'tw' | 'us' | 'oil';
const TABS: { key: Tab; label: string }[] = [
  { key: 'tw', label: '台股' },
  { key: 'us', label: '美國' },
  { key: 'oil', label: '原油' },
];
const STORE = 'zys-macro-tab';

export default function MacroPage() {
  const [tab, setTab] = useState<Tab>('tw');
  const [round, setRound] = useState(0);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);

  // 記住上次看的分頁(讀不到就用預設,不影響功能)
  useEffect(() => {
    try {
      const v = localStorage.getItem(STORE);
      if (v === 'tw' || v === 'us' || v === 'oil') setTab(v);
    } catch {}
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
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold">總體經濟</h1>
        <div className="flex gap-1" role="tablist" aria-label="市場">
          {TABS.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => pick(t.key)}
              className={`rounded-md border px-4 py-1.5 text-sm font-medium ${tab === t.key ? 'border-brand bg-brand text-white' : 'border-line bg-white text-ink-soft hover:bg-paper'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button onClick={refresh} className="ml-auto rounded-md border border-line bg-white px-3 py-1.5 text-sm font-medium text-ink-soft hover:bg-paper">
          更新資料
        </button>
      </div>
      <p className="-mt-3 text-xs text-ink-faint">
        {checkedAt ? `${checkedAt} 已重新讀取。` : ''}卡片上的「資料日」是最新一筆的日期;標示「尚未更新」代表來源還沒公布,系統會在公布後自動抓取。
      </p>

      {tab === 'tw' ? <TaiwanMarket key={`tw${round}`} /> : tab === 'us' ? <UsMarket key={`us${round}`} /> : <OilMarket key={`oil${round}`} />}
    </div>
  );
}
