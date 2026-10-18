import type { Logical, LogicalRange } from 'lightweight-charts';

/** 圖表預設顯示最近幾根 K 線(使用者沒有操作時);可以再縮放或拖曳看更早的資料 */
export const DEFAULT_VISIBLE_BARS = 25;

/** 一根 K 線的寬度下限(縮小時看完整一年)與上限(放大時最多放到多大),碰到極限就固定不動 */
export const MIN_SPACING = 2.5;
export const MAX_SPACING = 80;

/** 預設可視範圍:最近 DEFAULT_VISIBLE_BARS 根,最後一根貼齊右緣。 */
export const defaultRange = (total: number): LogicalRange => ({
  from: Math.max(0, total - DEFAULT_VISIBLE_BARS) as Logical,
  to: (total - 1) as Logical,
});
