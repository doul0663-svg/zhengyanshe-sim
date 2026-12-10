/** 學習頁共用的小元件：進度條、已學過記號 */

export function ProgressBar({ value, total }: { value: number; total: number }) {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0;
  return (
    <span className="block h-1.5 w-full overflow-hidden rounded-full bg-line-soft" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={value} aria-label={`已學 ${value}／${total} 課`}>
      <span className="block h-full rounded-full bg-brand transition-[width] duration-300" style={{ width: `${pct}%` }} />
    </span>
  );
}

export function DoneMark({ done, current = false }: { done: boolean; current?: boolean }) {
  return (
    <span
      className={`mt-1 flex h-[1.125rem] w-[1.125rem] shrink-0 items-center justify-center rounded-full border text-[0.7rem] font-bold leading-none ${
        done ? 'border-brand bg-brand text-white' : current ? 'border-brand bg-brand-soft' : 'border-line-strong'
      }`}
      aria-label={done ? '已學過' : '尚未學過'}
      role="img"
    >
      {done ? '✓' : ''}
    </span>
  );
}
