import { Suspense } from 'react';
import { LearnClient } from './LearnClient';

/**
 * 學習首頁分「課程教學」（系統教學、股票專業教學）與「影片教學」（/learn/channels）。
 * 網址：/learn?t=app|pro 看某條路線的目錄；/learn?l=課程id 直接打開某一課（舊連結 /learn?l=kd 也能用）。
 */
export default function LearnPage() {
  return (
    <Suspense fallback={<div className="card h-64 skeleton" role="status" aria-label="載入中" />}>
      <LearnClient />
    </Suspense>
  );
}
