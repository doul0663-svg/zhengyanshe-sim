import { fmtUpdated } from '@/lib/useFreshness';

/**
 * 一份數據一張卡:標題、資料日期、最後更新時間、內容(數字 + 圖),以及資料來源。
 * updatedAt 沒有值(資料庫函式尚未建立)時只顯示資料日。
 */
export function DataCard({
  title,
  dataDate,
  updatedAt,
  source,
  note,
  children,
}: {
  title: string;
  /** 資料所屬日期(例如最新交易日) */
  dataDate?: string | null;
  /** 最後一次成功更新的時間(ISO) */
  updatedAt?: string | null;
  source?: string;
  note?: string;
  children: React.ReactNode;
}) {
  const updated = fmtUpdated(updatedAt);
  return (
    <section className="card p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
        <h3 className="text-base font-bold">{title}</h3>
        <p className="text-xs text-ink-faint">
          {dataDate ? <span>資料日 {dataDate}</span> : <span>尚無資料</span>}
          {updated && <span className="ml-3">更新於 {updated}</span>}
        </p>
      </div>
      {children}
      {(source || note) && (
        <p className="mt-3 text-xs text-ink-faint">
          {note}
          {note && source ? ' ' : ''}
          {source && <span>資料來源:{source}</span>}
        </p>
      )}
    </section>
  );
}
