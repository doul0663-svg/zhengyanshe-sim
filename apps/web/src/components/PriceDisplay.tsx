import { fmtPrice, trendColor } from '@/lib/format';

/** 報價大數字:整數部分放大,小數部分縮小到 65%,數字等寬不抖動。字體用無襯線(比等寬程式碼字體更像一般看盤 App)。 */
export function BigPrice({ value }: { value: number | null }) {
  const text = fmtPrice(value);
  const dot = text.indexOf('.');
  if (dot < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, dot)}
      <span className="text-[0.65em] font-medium">{text.slice(dot)}</span>
    </>
  );
}

/** 大數字的外層樣式(顏色另外給) */
export const BIG_PRICE_CLASS = 'font-sans text-[2.25rem] font-semibold leading-none tabular-nums sm:text-[2.75rem]';

/** 漲跌行:▲／▼ 加絕對值與幅度(紅綠之外還有形狀,色盲也能分辨);平盤不加符號 */
export function ChangeLine({ change, pct, className = '' }: { change: number | null; pct: number | null; className?: string }) {
  return (
    <p className={`font-sans text-body font-medium tabular-nums ${trendColor(change)} ${className}`} style={{ letterSpacing: 0 }}>
      {change === null || change === 0 ? '' : change > 0 ? '▲ ' : '▼ '}
      {change === null ? '—' : fmtPrice(Math.abs(change))}
      {pct !== null && `（${Math.abs(pct).toFixed(2)}%）`}
    </p>
  );
}
