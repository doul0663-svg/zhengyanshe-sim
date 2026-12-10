/**
 * 兩欄卡片格線(平板橫放與電腦 ≥1024px 才分兩欄,手機與直放平板一欄)。規則寫在這裡,各頁不用自己排:
 * 1. 奇數張時最後一張跨兩欄,不留半排空白。
 * 2. 一般資料卡(DataCard)標題與圖例都固定一行,同排兩張卡內容切齊,「說明與來源」貼齊卡片底部。
 * 3. 可收合的卡靠上對齊,不會被旁邊展開的卡撐成空白卡。
 * 細節在 globals.css 的 .card-grid。
 */
export function CardGrid({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`card-grid grid grid-cols-1 gap-3 lg:grid-cols-2 ${className}`}>{children}</div>;
}
