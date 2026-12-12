'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { TrackId } from '@/lib/lessons-types';
import { ENTRIES, readLastTrack, saveLastTrack, trackOf, useDone } from './data';
import { LearnHub } from './LearnHub';
import { LessonView } from './LessonView';
import { TrackOverview } from './TrackOverview';

/** 依網址決定顯示哪一課或哪條路線的目錄 */
export function LearnClient() {
  const params = useSearchParams();
  const { done, ready, toggle, mark } = useDone();
  const entry = ENTRIES.get(params.get('l') ?? '');
  const tParam = trackOf(params.get('t'))?.id;
  // 網址沒指定路線時，用上次看的路線（讀不到就從 APP 教學開始）
  const [fallback, setFallback] = useState<TrackId>('app');
  useEffect(() => {
    const last = readLastTrack();
    if (last) setFallback(last);
  }, []);
  const trackId: TrackId = entry?.track.id ?? tParam ?? fallback;
  useEffect(() => {
    if (entry || tParam) saveLastTrack(trackId);
  }, [entry, tParam, trackId]);

  if (entry) return <LessonView entry={entry} done={done} toggle={toggle} mark={mark} />;
  // 網址沒指定路線也沒指定課：顯示學習首頁（課程教學／影片教學兩個欄位）
  if (!tParam) return <LearnHub done={done} />;
  return <TrackOverview trackId={trackId} done={done} ready={ready} />;
}
