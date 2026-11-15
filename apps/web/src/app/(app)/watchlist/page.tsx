'use client';

import { isAfterClose, isWeekend, taipeiParts } from '@zys/shared';
import { useQuotes } from '@/lib/hooks';
import { useWatchlist } from '@/lib/useWatchlist';
import { AddToWatchlist } from '@/components/AddToWatchlist';
import { WatchlistSection, useWatchBase, useWatchBeat } from '@/components/WatchlistSection';

/** 自選股:輸入代號或名稱加入、分類管理、看每檔的最新價。 */
export default function WatchlistPage() {
  const watch = useWatchlist();
  const codes = watch.codes ?? [];
  const quotes = useQuotes(codes);
  const base = useWatchBase(codes);
  useWatchBeat(codes);
  const nowParts = taipeiParts();
  const closedToday = !isWeekend(nowParts) && isAfterClose(nowParts);

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">自選股</h1>
      <AddToWatchlist watch={watch} />
      <WatchlistSection watch={watch} base={base} quotes={quotes.data} closedToday={closedToday} today={nowParts.date} />
    </div>
  );
}
