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
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">總體經濟</h1>
          <button onClick={refresh} className="btn-ghost !min-h-10 whitespace-nowrap">
            更新資料
          </button>
        </div>
        {/* 手機:三個分頁等寬排滿一列;≥sm:靠左的切換鈕群 */}
        <div className="segmented flex w-full sm:inline-flex sm:w-auto" role="tablist" aria-label="市場">
          {TABS.map((t) => (
            <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => pick(t.key)} className="flex-1 whitespace-nowrap sm:flex-none sm:px-8">
              {t.label}
            </button>
          ))}
        </div>
        <details className="text-caption text-ink-mute">
          <summary className="cursor-pointer select-none">
            資料說明{checkedAt ? ` · ${checkedAt} 已重新讀取` : ''}
          </summary>
          <p className="mt-1 leading-5">卡片上的「資料日」是最新一筆的日期；標示「尚未更新」代表來源還沒公布，系統會在公布後自動抓取。</p>
        </details>
      </div>

      {tab === 'tw' ? <TaiwanMarket key={`tw${round}`} /> : tab === 'us' ? <UsMarket key={`us${round}`} /> : <OilMarket key={`oil${round}`} />}
    </div>
  );
}
