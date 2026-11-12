import type { IChartApi, Time } from 'lightweight-charts';
import { chartTheme } from './chartTheme';

const UP = '#d63a3a'; // 台股:紅漲
const DOWN = '#168a5c'; // 綠跌

/**
 * 十字線旁的小標籤:顯示十字線所在那根 K 線的收盤價與漲跌幅(較前一根 K 線收盤)。
 * 所有 K 線圖共用。回傳清除函式(圖表重建或卸載時呼叫)。
 */
export function attachCloseTip(host: HTMLElement, chart: IChartApi, rows: { time: string; close: number }[]): () => void {
  host.style.position = 'relative';
  const index = new Map<string, number>();
  rows.forEach((r, i) => index.set(r.time, i));

  const tip = document.createElement('div');
  const T = chartTheme();
  tip.style.cssText = `position:absolute;z-index:5;display:none;pointer-events:none;padding:3px 8px;border-radius:6px;background:${T.tipBg};border:1px solid ${T.border};box-shadow:0 1px 4px rgba(15,27,45,0.15);font:600 12px var(--font-mono),monospace;white-space:nowrap;color:${T.ink}`;
  host.appendChild(tip);

  const onMove = (param: { time?: Time; point?: { x: number; y: number } }) => {
    const i = param.time !== undefined ? index.get(String(param.time)) : undefined;
    if (i === undefined || !param.point) {
      tip.style.display = 'none';
      return;
    }
    const close = rows[i]!.close;
    const prev = i > 0 ? rows[i - 1]!.close : null;
    const pct = prev ? (close / prev - 1) * 100 : null;
    const color = pct === null || pct === 0 ? T.text : pct > 0 ? UP : DOWN;
    const pctText = pct === null ? '—' : `${pct > 0 ? '+' : ''}${pct.toFixed(2)}%`;
    tip.innerHTML = `收 ${close.toLocaleString('zh-TW', { maximumFractionDigits: 2 })} <span style="color:${color}">${pctText}</span>`;
    tip.style.display = 'block';
    // 預設放在十字線右上方;靠近右邊或上邊時翻到另一側,不超出圖表
    const w = tip.offsetWidth;
    const h = tip.offsetHeight;
    const left = param.point.x + 14 + w > host.clientWidth - 60 ? param.point.x - 14 - w : param.point.x + 14;
    const top = param.point.y - 14 - h < 0 ? param.point.y + 14 : param.point.y - 14 - h;
    tip.style.left = `${Math.max(0, left)}px`;
    tip.style.top = `${Math.max(0, top)}px`;
  };
  chart.subscribeCrosshairMove(onMove);
  return () => {
    chart.unsubscribeCrosshairMove(onMove);
    tip.remove();
  };
}
