/**
 * 「學習」頁兩條路線（APP 教學、股票專業教學）共用的資料型別。
 * 結構：路線 Track → 級 Level → 單元 Unit → 課 Lesson；每個單元最後有「自我檢查」。
 * 課的 id 會存進 localStorage（'zys-learn-done'），已經發出去的 id 不要改名，否則舊的學習紀錄會對不上。
 */

export interface LessonSection {
  h: string;
  /** 一般段落 */
  p?: string[];
  /** 條列 */
  ul?: string[];
  /** 「舉例」框：數字都是為了說明而假設的，不是真實資料 */
  ex?: string[];
  /** 琥珀色的「要注意」提醒框 */
  warn?: string;
  /** 淡藍色的小提醒 */
  tip?: string;
  /** 互動小工具或圖解（放在段落文字後面）；元件在 app/(app)/learn/widgets.tsx */
  widget?: WidgetId;
}

/** 小工具代號，對照表在 app/(app)/learn/widgets.tsx */
export type WidgetId = string;

export interface Lesson {
  id: string;
  title: string;
  minutes: number;
  /** 清單上的一句話 */
  summary: string;
  /** 課程開頭的白話一句話 */
  plain: string;
  /** 在網站哪裡看（照著點的步驟）；網站沒有這項資料時不填 */
  where?: string[];
  sections: LessonSection[];
  /** 「到網站上看看」按鈕 */
  link?: { href: string; label: string };
  /** 資料來源與聲明 */
  source: string;
}

export interface QuizItem {
  q: string;
  a: string;
}

export interface Unit {
  id: string;
  title: string;
  /** 這個單元學完會懂什麼 */
  goal: string;
  lessons: Lesson[];
  /** 單元最後的自我檢查（2～3 題） */
  quiz: QuizItem[];
}

export interface Level {
  id: string;
  /** 第幾級（由淺入深） */
  no: number;
  title: string;
  desc: string;
  units: Unit[];
}

export type TrackId = 'app' | 'pro';

export interface Track {
  id: TrackId;
  title: string;
  desc: string;
  levels: Level[];
}

export const NOT_ADVICE = '本內容為一般知識說明，不構成投資建議。';
export const CALC = `指標由程式依證交所、櫃買中心的日 K 資料計算。${NOT_ADVICE}`;
export const EXAMPLE_NOTE = '「舉例」裡的數字都是為了說明而假設的，不是真實公司的資料。';

/** 把一條路線攤平成依序排列的課（上一課／下一課、進度計算用） */
export function flatLessons(track: Track): { lesson: Lesson; unit: Unit; level: Level }[] {
  return track.levels.flatMap((level) => level.units.flatMap((unit) => unit.lessons.map((lesson) => ({ lesson, unit, level }))));
}
