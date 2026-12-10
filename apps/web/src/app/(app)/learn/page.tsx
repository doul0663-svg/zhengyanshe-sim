import { Suspense } from 'react';
import { LearnClient } from './LearnClient';

/**
 * 學習：兩條路線。「APP 教學」教網站怎麼用；「股票專業教學」從零開始，由淺入深共 10 級。
 * 網址：/learn?t=app|pro 看某條路線的目錄；/learn?l=課程id 直接打開某一課（舊連結 /learn?l=kd 也能用）。
 */
export default function LearnPage() {
  return (
    <Suspense fallback={<div className="card h-64 skeleton" role="status" aria-label="載入中" />}>
      <LearnClient />
    </Suspense>
  );
}
