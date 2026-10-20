'use client';

import type { useCompanyProfile } from '@/lib/useCompanyProfile';
import { CompanyProfileView } from './CompanyProfileView';

type State = ReturnType<typeof useCompanyProfile>;

/**
 * 公司簡介分頁。資料分層:基本資料(官方 OpenAPI,每週同步)→ 子公司(財報附註表格)→ 敘述內容(年報整理的 AI 草稿)。
 * 沒有敘述內容時顯示「詳細資料尚未建立」與「申請建立」按鈕;敘述內容是 draft 時,上方標示「AI 草稿,尚未核對」。
 */
export function CompanyProfileTab({ state, knownCodes }: { state: State; knownCodes: Set<string>; industry?: string | null }) {
  const { basic, profile, subs, market, peers, loading, requested, error, request } = state;
  if (loading) return <div className="card h-64 animate-pulse bg-paper" />;

  if (!basic && !profile) {
    return (
      <div className="card p-6 text-sm leading-relaxed text-ink-soft">
        <h2 className="mb-2 text-lg font-bold text-ink">這家公司的基本資料還沒有同步</h2>
        公司基本資料每週由證交所、櫃買中心的公開資料自動同步,這檔可能是新上市櫃或不屬於一般公司(例如 ETF),所以沒有資料。
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {profile?.status === 'draft' && (
        <div role="note" className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-900">
          <b>AI 草稿,尚未核對。</b>以下「子公司與轉投資、產業地位與核心產品」由 AI 依官方年報與財報整理,可能有誤或過時,請以公司公告與財報為準。
        </div>
      )}
      {profile?.status === 'reviewed' && (
        <p className="rounded-md bg-paper px-4 py-2.5 text-xs text-ink-soft">內容已由社內核對。仍整理自公開資料,可能過時,請以公司公告與財報為準。</p>
      )}

      <CompanyProfileView basic={basic} profile={profile} subs={subs} market={market} peers={peers} knownCodes={knownCodes} />

      {!profile && (
        <div className="card p-6 text-sm leading-relaxed text-ink-soft">
          <h2 className="mb-2 text-lg font-bold text-ink">詳細資料尚未建立</h2>
          這家公司還沒有「子公司與轉投資、產業地位與核心產品」的整理。按下「申請建立」,我們會依申請人數排序,每週處理。
          <div className="mt-3">
            <button onClick={request} disabled={requested} className="btn-primary disabled:opacity-60">
              {requested ? '已送出申請' : '申請建立'}
            </button>
            {error && <span role="alert" className="ml-3 text-up">{error}</span>}
          </div>
        </div>
      )}
    </div>
  );
}
