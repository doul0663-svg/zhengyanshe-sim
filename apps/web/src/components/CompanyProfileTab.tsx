'use client';

import { fmtDateTime } from '@/lib/format';
import type { useCompanyProfile } from '@/lib/useCompanyProfile';
import { CompanyProfileView } from './CompanyProfileView';

type State = ReturnType<typeof useCompanyProfile>;

/** 公司概況分頁:顯示審核狀態,幹部可以核准或退回草稿;社員只看得到已核准的內容。 */
/** 科技類產業的競爭格局與市占變動較快,過時提醒的期限比其他產業短(90 天對 180 天) */
const TECH_INDUSTRIES = new Set(['半導體業', '電子零組件業', '電腦及週邊設備業', '光電業', '通信網路業', '其他電子業', '電子通路業', '資訊服務業', '數位雲端']);
const STALE_DAYS_TECH = 90;
const STALE_DAYS_DEFAULT = 180;

export function CompanyProfileTab({ state, knownCodes, industry }: { state: State; knownCodes: Set<string>; industry?: string | null }) {
  const { profile, isAdmin, loading, error, review } = state;
  if (loading) return <div className="card h-64 animate-pulse bg-paper" />;

  if (!profile) {
    return (
      <div className="card p-6 text-sm leading-relaxed text-ink-soft">
        <h2 className="mb-2 text-lg font-bold text-ink">公司概況尚未提供</h2>
        這檔股票的公司概況(所屬集團、競爭者、產業地位、護城河)還在整理或等待幹部審核。內容需要附上來源並經過審核才會顯示,避免放上錯誤或過時的資訊。
      </div>
    );
  }

  // 來源的查詢日期超過 180 天:自動提醒內容可能過時(公司的集團、競爭格局會隨時間改變)
  const newest = profile.sources.reduce((m, s) => (s.accessed > m ? s.accessed : m), '');
  const ageDays = newest ? Math.round((Date.now() - Date.parse(newest)) / 86_400_000) : 0;
  const limit = industry && TECH_INDUSTRIES.has(industry) ? STALE_DAYS_TECH : STALE_DAYS_DEFAULT;
  const stale = ageDays > limit;

  return (
    <div className="space-y-5">
      {stale && (
        <div role="alert" className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <b>內容可能過時:</b>這份概況的來源最近一次查詢是 {ageDays} 天前({newest})。公司的集團關係、競爭者與市占率會隨時間改變,請幹部重新核對來源後再參考。{limit === STALE_DAYS_TECH ? '(科技類產業變動較快,提醒期限為 3 個月。)' : ''}
        </div>
      )}
      {profile.status === 'draft' ? (
        <div className="rounded-md border border-amber-300 bg-amber-50 p-4 text-sm leading-relaxed text-amber-900">
          <p className="font-bold">草稿:尚未審核,只有幹部看得到</p>
          <p className="mt-1">
            這份內容由 AI 查公開資料整理,每一項都附了來源。請對照來源確認事實(持股比例、市占率、競爭者)沒有錯、護城河的評語合理,再按「核准發布」讓社員看到。
          </p>
          {isAdmin && (
            <button onClick={() => review(true)} className="btn-primary mt-3">
              核准發布
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-paper px-4 py-2.5 text-xs text-ink-soft">
          <span>
            已由幹部審核{profile.reviewed_at ? `(${fmtDateTime(profile.reviewed_at)})` : ''}。內容整理自公開資料,可能過時,請以公司公告與財報為準;護城河評語是分析意見,不是事實。
          </span>
          {isAdmin && (
            <button onClick={() => review(false)} className="text-brand hover:underline">
              退回草稿
            </button>
          )}
        </div>
      )}
      {error && <p role="alert" className="text-sm text-up">{error}</p>}
      <CompanyProfileView profile={profile} knownCodes={knownCodes} />
    </div>
  );
}
