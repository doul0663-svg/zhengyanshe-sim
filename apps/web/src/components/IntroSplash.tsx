'use client';

import { useState } from 'react';
import { APP_NAME } from '@/lib/brand';
import { BrandMark } from './BrandMark';

/**
 * 開啟網站時的動畫(2 秒):K 線一根一根長出來、均線畫過、名稱淡入,之後自動淡出;點一下可以略過。
 * 動畫本身是純 CSS(樣式在 globals.css),不依賴 JS;是否播放由 layout 的一小段前置程式決定
 * (同一個瀏覽分頁只播一次;系統設定「減少動態效果」的人不播放)。底色與登入頁相同(.brand-bg)。
 */
export function IntroSplash() {
  const [skipped, setSkipped] = useState(false);
  return (
    <div id="zys-intro" className={`brand-bg ${skipped ? 'hidden' : ''}`} onClick={() => setSkipped(true)} aria-hidden="true">
      <BrandMark animate width={240} className="zys-intro-chart" />
      <div className="zys-t zys-t1">{APP_NAME}</div>
      <div className="zys-t zys-t2">看盤、學習、思考</div>
      <div className="zys-skip">點一下略過</div>
    </div>
  );
}
