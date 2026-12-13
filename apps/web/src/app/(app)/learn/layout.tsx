/** 學習區共用外框。data-zys-learn 是給 globals.css 的標記：平板放大字級時避開學習區（課程在平板上的字已經剛好）。 */
export default function LearnLayout({ children }: { children: React.ReactNode }) {
  return <div data-zys-learn="">{children}</div>;
}
