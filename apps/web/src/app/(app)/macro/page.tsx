'use client';

import { useEffect, useState } from 'react';
import { MacroCharts } from '@/components/MacroCharts';
import { MarketCharts } from '@/components/MarketCharts';
import { MarketHeatmap } from '@/components/MarketHeatmap';
import { TaiwanOverview, UsMacroOverview } from '@/components/MarketOverview';
import { UsIndices } from '@/components/UsIndices';

type Tab = 'tw' | 'us';
const TABS: { key: Tab; label: string; hint: string }[] = [
  { key: 'tw', label: '台股', hint: '期貨、選擇權與全市場資金流向' },
  { key: 'us', label: '美國', hint: '美股四大指數與重大經濟數據' },
];
const STORE = 'zys-macro-tab';

export default function MacroPage() {
  const [tab, setTab] = useState<Tab>('tw');

  // 記住上次看的分頁(讀不到就用預設,不影響功能)
  useEffect(() => {
    try {
      const v = localStorage.getItem(STORE);
      if (v === 'tw' || v === 'us') setTab(v);
    } catch {}
  }, []);
  const pick = (t: Tab) => {
    setTab(t);
    try {
      localStorage.setItem(STORE, t);
    } catch {}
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
        <span className="text-sm text-ink-faint">{TABS.find((t) => t.key === tab)!.hint}</span>
      </div>

      {tab === 'tw' ? (
        <>
          <TaiwanOverview />
          <MarketHeatmap />
          <MarketCharts />
        </>
      ) : (
        <>
          <UsIndices />
          <UsMacroOverview />
          <MacroCharts />
        </>
      )}
    </div>
  );
}
