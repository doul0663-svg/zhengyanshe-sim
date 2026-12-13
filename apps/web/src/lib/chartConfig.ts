import type { IChartApi, ISeriesApi, Logical, LogicalRange, MouseEventParams, SeriesType } from 'lightweight-charts';
import { fmtYmd } from './format';

/** 一根 K 線的寬度下限(縮小時看完整一年)與上限(放大時最多放到多大),碰到極限就固定不動 */
export const MIN_SPACING = 2.5;
export const MAX_SPACING = 80;

/**
 * 一打開時看到幾根 K 線:依圖表寬度算,讓每根 K 棒在手機約 5px、平板以上約 7px 寬。
 * 結果大約是手機 55 根(約 3 個月)、平板與電腦 130～150 根(約半年);最少 40、最多 150 根。
 * 寬度一樣時 K 棒粗細一樣,波動看起來的陡度才不會被放大。
 */
export const visibleBars = (width: number): number => {
  const w = width > 0 ? width : typeof window !== 'undefined' ? window.innerWidth : 800;
  const plot = Math.max(0, w - 60); // 扣掉右側價格軸
  const spacing = w < 640 ? 5 : 7;
  return Math.max(40, Math.min(150, Math.round(plot / spacing)));
};

/** 預設可視範圍:依寬度算出的最近幾根,最後一根貼齊右緣。width 傳圖表容器寬度。 */
export const defaultRange = (total: number, width = 0): LogicalRange => ({
  from: Math.max(0, total - visibleBars(width)) as Logical,
  to: (total - 1) as Logical,
});

/**
 * 設定圖表一打開的可視範圍。容器寬度還是 0(卡片還在展開、版面還沒算好)時先等寬度出來;
 * 圖表自己的尺寸會比容器晚一點更新,所以剛建立的前 1.5 秒內,只要寬度變了就在下一個畫面重新套用一次,
 * 否則圖表可能被鎖在錯的範圍,看起來整張空白(只剩刻度)。使用者一動手縮放或拖曳就停止。回傳清除函式。
 */
export function applyInitialRange(charts: IChartApi[], el: HTMLElement | null | undefined, total: number, saved?: LogicalRange): () => void {
  let done = false;
  let raf = 0;
  const apply = () => {
    if (done) return;
    const r = saved ?? defaultRange(total, el?.clientWidth ?? 0);
    charts.forEach((c) => c.timeScale().setVisibleLogicalRange(r));
  };
  const later = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => requestAnimationFrame(apply));
  };
  if (!el || typeof ResizeObserver === 'undefined') {
    apply();
    return () => {};
  }
  if (el.clientWidth > 0) {
    apply();
    later();
  }
  let lastW = el.clientWidth;
  const ro = new ResizeObserver(() => {
    const w = el.clientWidth;
    if (w > 0 && w !== lastW) later();
    lastW = w;
  });
  ro.observe(el);
  // 使用者開始操作(按下、滾輪)就不再自動套用
  const stop = () => {
    done = true;
    ro.disconnect();
  };
  el.addEventListener('pointerdown', stop, { once: true });
  el.addEventListener('wheel', stop, { once: true, passive: true });
  const timer = setTimeout(() => ro.disconnect(), 1500);
  return () => {
    done = true;
    clearTimeout(timer);
    cancelAnimationFrame(raf);
    ro.disconnect();
    el.removeEventListener('pointerdown', stop);
    el.removeEventListener('wheel', stop);
  };
}

/** 價格軸刻度:刻度剛好都是整數時就不顯示「.00」(例如加權指數 46000),省下手機寬度;最新價標籤仍顯示完整小數 */
export const tickPrices = (ps: number[]): string[] =>
  ps.every((p) => Math.abs(p - Math.round(p)) < 1e-6) ? ps.map((p) => String(Math.round(p))) : ps.map((p) => p.toFixed(2));

/**
 * 手機上主圖(K 線)的高度:和個股「報價」頁一樣用 300px 的窄版,K 棒比例比較清楚;
 * 平板以上回傳 undefined,沿用各圖表原本的高度。
 */
export const PHONE_PRICE_HEIGHT = 300;

/**
 * 平板與電腦的 K 線主圖高度:約佔畫面高度一半(320～500px),
 * 讓 K 線和下方的指標狀態能出現在同一個畫面,不用一打開就要往下滑。
 */
export const mainChartHeight = (): number =>
  typeof window === 'undefined' ? 450 : Math.round(Math.max(280, Math.min(500, window.innerHeight * 0.5, window.innerHeight - 400))); // 約半個螢幕高,且扣掉個股頁上方標題與分頁(約 400px)後仍放得下

/** MACD、KD、RSI 等副圖高度:手機 130px;平板以上約畫面高度兩成(140px 起,不超過原本高度) */
export const subChartHeight = (base: number): number => {
  if (typeof window === 'undefined') return base;
  if (window.innerWidth < 640) return 130;
  return Math.round(Math.min(base, Math.max(140, window.innerHeight * 0.2)));
};
export const phonePriceHeight = (): number | undefined => (typeof window !== 'undefined' && window.innerWidth < 640 ? PHONE_PRICE_HEIGHT : undefined);

/**
 * 十字線的橫線固定在滑鼠所在那根 K 棒的「收盤價」。
 * 圖表內建的磁吸模式會吸到最近的那條線（均線、布林通道、轉折線…），看到的價格就不是收盤價。
 * 用法：圖表的 crosshair.mode 設為 0（一般模式），加入 K 線後呼叫這個函式；回傳值用來取消。
 */
export function pinCrosshairToClose(chart: IChartApi, candle: ISeriesApi<SeriesType>, bars: { time: string; close: number }[]): () => void {
  const close = new Map(bars.map((b) => [b.time, b.close]));
  let pinned = false;
  const onMove = (param: MouseEventParams) => {
    if (!param.time || !param.point) {
      // 滑鼠離開圖表：把程式放上去的十字線收掉（只收一次，避免來回觸發）
      if (pinned) {
        pinned = false;
        chart.clearCrosshairPosition();
      }
      return;
    }
    const c = close.get(String(param.time));
    if (c === undefined) return;
    const y = candle.priceToCoordinate(c);
    if (y !== null && Math.abs(param.point.y - y) < 0.5) return; // 已經在收盤價上
    pinned = true;
    chart.setCrosshairPosition(c, param.time, candle);
  };
  chart.subscribeCrosshairMove(onMove);
  return () => chart.unsubscribeCrosshairMove(onMove);
}

/** 十字線底下的日期:統一顯示成「2026 12/13」,不用套件預設的「13 12月 '26」。 */
export const timeFmt = (t: unknown): string => {
  if (typeof t === 'string') return fmtYmd(t);
  if (t && typeof t === 'object' && 'year' in t) {
    const b = t as { year: number; month: number; day: number };
    return `${b.year} ${b.month}/${b.day}`;
  }
  if (typeof t === 'number') return fmtYmd(new Date(t * 1000).toISOString().slice(0, 10));
  return '';
};

/** 月資料(例如月營收)用「2026 12月」。 */
export const monthFmt = (t: unknown): string => {
  const s = typeof t === 'string' ? t : timeFmt(t);
  return typeof t === 'string' ? `${s.slice(0, 4)} ${Number(s.slice(5, 7))}月` : s;
};
