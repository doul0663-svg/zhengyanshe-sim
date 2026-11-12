import { isDark } from './theme';

/**
 * 圖表的顏色(lightweight-charts 要在 JS 裡直接給顏色,吃不到 CSS 變數),依目前是淺色或深夜模式決定。
 * 切換模式時 (app)/layout 會重新建立頁面內容,圖表就會用新的顏色重畫。
 */
export function chartTheme() {
  const d = isDark();
  return {
    bg: d ? '#141e2e' : '#ffffff', // 圖表底(= 卡片 surface)
    text: d ? '#9aa8bd' : '#4a5568', // 座標軸文字
    grid: d ? '#1f2c42' : '#eef1f5', // 格線
    border: d ? '#2a3a55' : '#d3dae4', // 座標軸與框線
    ink: d ? '#e6ebf2' : '#0f1b2d', // 深色折線(河流圖、形態連線等)改成淺色
    slate: d ? '#9fb0c8' : '#3b4a63', // 加權指數疊加線
    dim: d ? '#7a8aa3' : '#8a94a6', // 參考線
    tipBg: d ? 'rgba(20,30,46,0.96)' : 'rgba(255,255,255,0.96)', // 十字線標籤底
  };
}
