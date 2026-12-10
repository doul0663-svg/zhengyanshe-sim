import type { IChartApi, Logical, LogicalRange } from 'lightweight-charts';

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
 * 設定圖表一打開的可視範圍。若容器寬度還是 0(卡片還在展開、版面還沒算好),
 * 先等寬度出來再設,否則圖表會被鎖在錯的範圍,看起來整張空白。回傳清除函式。
 */
export function applyInitialRange(charts: IChartApi[], el: HTMLElement | null | undefined, total: number, saved?: LogicalRange): () => void {
  const apply = () => {
    const r = saved ?? defaultRange(total, el?.clientWidth ?? 0);
    charts.forEach((c) => c.timeScale().setVisibleLogicalRange(r));
  };
  if (!el || el.clientWidth > 0 || typeof ResizeObserver === 'undefined') {
    apply();
    return () => {};
  }
  const ro = new ResizeObserver(() => {
    if (el.clientWidth > 0) {
      ro.disconnect();
      apply();
    }
  });
  ro.observe(el);
  return () => ro.disconnect();
}

/** 價格軸刻度:刻度剛好都是整數時就不顯示「.00」(例如加權指數 46000),省下手機寬度;最新價標籤仍顯示完整小數 */
export const tickPrices = (ps: number[]): string[] =>
  ps.every((p) => Math.abs(p - Math.round(p)) < 1e-6) ? ps.map((p) => String(Math.round(p))) : ps.map((p) => p.toFixed(2));

/**
 * 手機上主圖(K 線)的高度:和個股「報價」頁一樣用 300px 的窄版,K 棒比例比較清楚;
 * 平板以上回傳 undefined,沿用各圖表原本的高度。
 */
export const PHONE_PRICE_HEIGHT = 300;
export const phonePriceHeight = (): number | undefined => (typeof window !== 'undefined' && window.innerWidth < 640 ? PHONE_PRICE_HEIGHT : undefined);
