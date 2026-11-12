'use client';

import type { useCompanyProfile } from '@/lib/useCompanyProfile';
import { CompanyProfileView } from './CompanyProfileView';

type State = ReturnType<typeof useCompanyProfile>;

/**
 * 公司簡介分頁。資料分層:基本資料(官方 OpenAPI,每週同步)→ 子公司(財報附註表格)→ 敘述內容(年報整理的 AI 草稿)。
 * 沒有敘述內容時顯示「詳細資料尚未建立」與「申請建立」按鈕;敘述內容是 draft 時,上方標示「AI 草稿,尚未核對」。
 */
export function CompanyProfileTab({ state, knownCodes }: { state: State; knownCodes: Set<string>; industry?: string | null }) {
  const { basic, profile, subs, parents, market, loading, requested, error, request } = state;
  if (loading) return <div className="card h-64 skeleton" />;

  if (!basic && !profile) {
    return (
      <div className="card p-6 text-[15px] leading-7 text-ink-soft">
        <h2 className="mb-2 text-lg font-bold text-ink">這家公司的基本資料還沒有同步</h2>
        公司基本資料每週由證交所、櫃買中心的公開資料自動同步,這檔可能是新上市櫃或不屬於一般公司(例如 ETF),所以沒有資料。
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <DataNotice />
      {profile?.status === 'draft' && (
        <div role="note" className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-[15px] leading-7 text-amber-900">
          <b>AI 草稿,尚未核對。</b>以下「子公司與轉投資、產業地位與核心產品」由 AI 依官方年報與財報整理,可能有誤或過時,請以公司公告與財報為準。
        </div>
      )}
      {profile?.status === 'reviewed' && (
        <p className="rounded-md bg-paper px-4 py-3 text-[13px] leading-6 text-ink-soft">內容已由社內核對。仍整理自公開資料,可能過時,請以公司公告與財報為準。</p>
      )}

      <CompanyProfileView basic={basic} profile={profile} subs={subs} parents={parents} market={market} knownCodes={knownCodes} />

      {!profile && (
        <div className="card p-6 text-[15px] leading-7 text-ink-soft">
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

/** 醒目的資料來源與免責聲明(公司概況的資料不是即時的,而且可能已經過時) */
function DataNotice() {
  return (
    <div role="note" className="rounded-lg border-2 border-amber-400 bg-amber-50 px-5 py-4 text-[15px] leading-7 text-amber-950">
      <p className="text-base font-bold">⚠ 請先看:資料來源與使用提醒</p>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        <li>
          <b>資料來源:</b>公司基本資料取自證交所、櫃買中心的公開資料(每週日自動更新一次);子公司、轉投資、產業地位與核心產品整理自公開資訊觀測站的最新年報與合併財報(通常一年更新一次);股價與市值取自最近一個交易日的收盤價(每個交易日收盤後更新)。
        </li>
        <li>
          <b>不是即時資料:</b>這一頁的內容可能是歷史數據,不代表公司目前的狀態。公司的董事長、持股、營收、子公司、市場地位隨時可能已經改變。
        </li>
        <li>
          <b>請留意即時新聞:</b>投資前請務必查看最新的新聞、重大訊息公告與最新財報,並以公司公告為準。
        </li>
        <li>市占率與地位是公司在年報中的自述,不是第三方統計;本頁不構成任何投資建議。</li>
      </ul>
    </div>
  );
}
