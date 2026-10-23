import { fmtYmd } from '@/lib/format';
import { fmtUpdated } from '@/lib/useFreshness';

/**
 * 一份數據一張卡:標題、資料日期、最後更新時間、內容(數字 + 圖);說明與資料來源收在「說明」裡,點開才看。
 * 傳入 expectedDate(現在應該已有的最新交易日),資料日比它舊時會顯示「資料停在 M/D,尚未更新」。
 * updatedAt 沒有值(資料庫函式尚未建立)時只顯示資料日。
 */
export function DataCard({
  title,
  dataDate,
  updatedAt,
  expectedDate,
  source,
  note,
  children,
}: {
  title: string;
  /** 資料所屬日期(例如最新交易日) */
  dataDate?: string | null;
  /** 最後一次成功更新的時間(ISO) */
  updatedAt?: string | null;
  /** 現在應該已經有的最新交易日(YYYY-MM-DD) */
  expectedDate?: string;
  source?: string;
  note?: string;
  children: React.ReactNode;
}) {
  const updated = fmtUpdated(updatedAt);
  const stale = !!dataDate && !!expectedDate && dataDate < expectedDate;
  const md = (d: string) => fmtYmd(d);
  return (
    <section className="card p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h3 className="text-base font-bold">{title}</h3>
        <p className="flex flex-wrap items-center gap-2 text-xs text-ink-faint">
          {dataDate ? <span>資料日 {fmtYmd(dataDate)}</span> : <span>尚無資料</span>}
          {stale && <span className="rounded bg-amber-100 px-1.5 py-0.5 font-medium text-amber-800">尚未更新:停在 {md(dataDate!)}</span>}
          {updated && <span>更新於 {updated}</span>}
        </p>
      </div>
      {children}
      {(source || note) && (
        <details className="mt-3 text-xs text-ink-faint">
          <summary className="cursor-pointer select-none">說明與來源</summary>
          <p className="mt-1">
            {note}
            {note && source ? ' ' : ''}
            {source && <span>資料來源:{source}</span>}
          </p>
        </details>
      )}
    </section>
  );
}
