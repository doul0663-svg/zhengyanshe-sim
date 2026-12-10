'use client';

import { useCallback, useEffect, useState } from 'react';
import { APP_TRACK } from '@/lib/lessons';
import { PRO_TRACK } from '@/lib/curriculum';
import { flatLessons, type Lesson, type Level, type Track, type TrackId, type Unit } from '@/lib/lessons-types';

/** 「已學過」的課（只記在這台裝置）；舊版學習頁就用這個 key，不要改名 */
const STORE = 'zys-learn-done';
/** 上次看的路線 */
const TRACK_STORE = 'zys-learn-track';

export const TRACKS: Track[] = [APP_TRACK, PRO_TRACK];
export const trackOf = (id: string | null | undefined): Track | undefined => TRACKS.find((t) => t.id === id);

export interface Entry {
  lesson: Lesson;
  unit: Unit;
  level: Level;
  track: Track;
  /** 在路線中的順序（0 起） */
  index: number;
}

/** 課 id → 位置（兩條路線合在一起；id 不會重複） */
export const ENTRIES = new Map<string, Entry>();
export const TRACK_LESSONS: Record<TrackId, Entry[]> = { app: [], pro: [] };
for (const track of TRACKS) {
  flatLessons(track).forEach(({ lesson, unit, level }, index) => {
    if (process.env.NODE_ENV !== 'production' && ENTRIES.has(lesson.id)) console.warn(`學習頁：課程 id 重複 ${lesson.id}`);
    const e: Entry = { lesson, unit, level, track, index };
    ENTRIES.set(lesson.id, e);
    TRACK_LESSONS[track.id].push(e);
  });
}

export const lessonHref = (id: string) => `/learn?l=${encodeURIComponent(id)}`;
export const trackHref = (t: TrackId, anchor?: string) => `/learn?t=${t}${anchor ? `#${anchor}` : ''}`;

/** 讀寫「已學過」的記號；讀不到儲存空間就當作都沒學過，不影響使用 */
export function useDone() {
  const [done, setDone] = useState<Set<string>>(new Set());
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORE);
      if (raw) {
        const arr = JSON.parse(raw) as unknown;
        if (Array.isArray(arr)) setDone(new Set(arr.filter((x): x is string => typeof x === 'string')));
      }
    } catch {
      /* 沒有儲存空間就不記 */
    }
    setReady(true);
  }, []);
  const save = (n: Set<string>) => {
    try {
      localStorage.setItem(STORE, JSON.stringify([...n]));
    } catch {
      /* 不影響使用 */
    }
  };
  const toggle = useCallback((id: string) => {
    setDone((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      save(n);
      return n;
    });
  }, []);
  const mark = useCallback((id: string) => {
    setDone((prev) => {
      if (prev.has(id)) return prev;
      const n = new Set(prev);
      n.add(id);
      save(n);
      return n;
    });
  }, []);
  return { done, ready, toggle, mark };
}

export function readLastTrack(): TrackId | null {
  try {
    const v = localStorage.getItem(TRACK_STORE);
    return v === 'app' || v === 'pro' ? v : null;
  } catch {
    return null;
  }
}
export function saveLastTrack(t: TrackId) {
  try {
    localStorage.setItem(TRACK_STORE, t);
  } catch {
    /* 不影響使用 */
  }
}

/** 一組課裡學過幾課 */
export function countDone(lessons: Lesson[], done: Set<string>) {
  return lessons.reduce((n, l) => n + (done.has(l.id) ? 1 : 0), 0);
}
export const levelLessons = (level: Level) => level.units.flatMap((u) => u.lessons);
