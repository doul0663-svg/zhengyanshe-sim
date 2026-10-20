'use client';

import Link from 'next/link';
import { MOAT_SOURCES, type CompanyBasic, type CompanyProfileRow, type CompanySubsidiary, type MoatLevel } from '@zys/shared';

const LEVEL: Record<MoatLevel, string> = {
  強: 'bg-up text-white', // 沿用台股顏色:紅=強、綠=弱(只表示護城河強弱的分析意見,不代表股價漲跌)
  中: 'bg-blue-100 text-brand',
  弱: 'bg-down text-white',
  無: 'bg-paper text-ink-faint',
};

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">{title}</h2>
        {hint && <p className="text-xs text-ink-faint">{hint}</p>}
      </div>
      <div className="mt-3 space-y-3 text-sm leading-relaxed">{children}</div>
    </section>
  );
}

const Empty = ({ children }: { children: React.ReactNode }) => <span className="text-ink-faint">{children}</span>;

const money = (v: number | null) => (v === null ? null : v >= 1e8 ? `${(v / 1e8).toLocaleString('zh-TW', { maximumFractionDigits: 2 })} 億元` : `${(v / 1e4).toLocaleString('zh-TW', { maximumFractionDigits: 0 })} 萬元`);

/** 公司簡介的內容呈現(純顯示)。 */
export function CompanyProfileView({ basic, profile, subs, knownCodes }: { basic: CompanyBasic | null; profile: CompanyProfileRow | null; subs: CompanySubsidiary[]; knownCodes?: Set<string> }) {
  const moat = profile?.moat ?? {};
  const link = (code: string | null | undefined, text: string) =>
    code && knownCodes?.has(code) ? (
      <Link href={`/stock/${code}`} className="text-brand hover:underline">
        {text}
      </Link>
    ) : (
      text
    );

  return (
    <div className="space-y-5">
      {basic && (
        <Section title="公司基本資料" hint="證交所、櫃買中心公開資料,每週同步">
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[7rem_1fr_7rem_1fr]">
            <dt className="label">公司全名</dt>
            <dd className="sm:col-span-3">{basic.name}</dd>
            <dt className="label">市場別</dt>
            <dd>{basic.market === 'TWSE' ? '上市' : '上櫃'}</dd>
            <dt className="label">產業別</dt>
            <dd>{basic.industry ?? <Empty>—</Empty>}</dd>
            <dt className="label">董事長</dt>
            <dd>{basic.chairman ?? <Empty>—</Empty>}</dd>
            <dt className="label">總經理</dt>
            <dd>{basic.general_manager ?? <Empty>—</Empty>}</dd>
            <dt className="label">成立日期</dt>
            <dd className="num">{basic.established_date ?? <Empty>—</Empty>}</dd>
            <dt className="label">{basic.market === 'TWSE' ? '上市日期' : '上櫃日期'}</dt>
            <dd className="num">{basic.listed_date ?? <Empty>—</Empty>}</dd>
            <dt className="label">實收資本額</dt>
            <dd className="num">{money(basic.capital) ?? <Empty>—</Empty>}</dd>
            <dt className="label">公司網站</dt>
            <dd className="truncate">
              {basic.website ? (
                <a href={basic.website} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">
                  {basic.website.replace(/^https?:\/\//, '')}
                </a>
              ) : (
                <Empty>—</Empty>
              )}
            </dd>
          </dl>
        </Section>
      )}

      {(profile || subs.length > 0) && (
        <Section title="所屬集團與母子公司" hint={subs[0] ? `子公司資料:${subs[0].source_year} 年度合併財報附註(逐列轉錄,未經改寫)` : undefined}>
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[7rem_1fr]">
            <dt className="label">所屬集團</dt>
            <dd>{profile?.group_name ?? <Empty>查無所屬特定集團</Empty>}</dd>
          </dl>
          {subs.length > 0 ? (
            <div className="overflow-x-auto">
              <p className="label mb-1.5">直接持有的子公司</p>
              <table className="w-full min-w-[520px]">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-ink-faint">
                    <th className="py-2 font-normal">子公司</th>
                    <th className="text-right font-normal">持股比例</th>
                    <th className="pl-4 font-normal">合併報表</th>
                    <th className="font-normal">主要營業項目</th>
                  </tr>
                </thead>
                <tbody>
                  {subs.map((s) => (
                    <tr key={s.sub_name} className="border-b border-line/60 align-top">
                      <td className="py-2 pr-3 font-medium">
                        {link(s.sub_stock_id, s.sub_name)}
                        {s.sub_stock_id && <span className="num ml-1.5 text-xs font-normal text-ink-faint">{s.sub_stock_id}</span>}
                      </td>
                      <td className="num text-right">{s.stake === null ? '—' : `${s.stake.toFixed(2)}%`}</td>
                      <td className="pl-4 text-ink-soft">{s.consolidated === null ? '—' : s.consolidated ? '是' : '否'}</td>
                      <td className="text-ink-soft">{s.business ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p><Empty>尚未建立子公司資料</Empty></p>
          )}
        </Section>
      )}

      {profile && (
        <>
          <Section title="產業地位與核心產品">
            <div>
              <p className="label mb-1">核心產品與技術</p>
              <p>{profile.products ?? <Empty>資料不足</Empty>}</p>
            </div>
            <div>
              <p className="label mb-1">在產業中的地位</p>
              <p>{profile.position ?? <Empty>資料不足</Empty>}</p>
            </div>
          </Section>

          <Section title="主要競爭者" hint="依競爭面向列出,不代表排名">
            {profile.competitors.length === 0 ? (
              <p><Empty>年報中沒有明確提到競爭對手</Empty></p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px]">
                  <thead>
                    <tr className="border-b border-line text-left text-xs text-ink-faint">
                      <th className="py-2 font-normal">公司</th>
                      <th className="font-normal">競爭面向</th>
                      <th className="font-normal">說明</th>
                    </tr>
                  </thead>
                  <tbody>
                    {profile.competitors.map((c) => (
                      <tr key={c.name} className="border-b border-line/60 align-top">
                        <td className="py-2 pr-3 font-medium">
                          {link(c.stock_id, c.name)}
                          {c.stock_id && <span className="num ml-1.5 text-xs font-normal text-ink-faint">{c.stock_id}</span>}
                        </td>
                        <td className="pr-3 text-ink-soft">{c.aspect ?? '—'}</td>
                        <td className="text-ink-soft">{c.note ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>

          <Section title="護城河" hint="以五種常見來源分析;強弱是分析意見,不是事實。顏色沿用台股慣例:紅=強、綠=弱,不代表股價漲跌">
            <ul className="divide-y divide-line rounded-md border border-line">
              {MOAT_SOURCES.map((s) => {
                const m = moat[s.key];
                return (
                  <li key={s.key} className="flex gap-4 p-3">
                    <div className="flex w-28 shrink-0 flex-col items-start gap-1.5">
                      <span className="font-bold">{s.name}</span>
                      {m && <span className={`rounded px-2 py-0.5 text-xs font-medium ${LEVEL[m.level] ?? ''}`}>{m.level}</span>}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-xs text-ink-faint">{s.desc}</p>
                      {m && <p>{m.reason}</p>}
                    </div>
                  </li>
                );
              })}
            </ul>
            {moat.summary && <p className="rounded-md bg-paper px-3 py-2">{moat.summary}</p>}
            <p className="text-xs leading-relaxed text-ink-faint">
              分析框架參考 Pat Dorsey《The Little Book That Builds Wealth》(Morningstar)提出的護城河來源。這裡的「強、中、弱、無」是本站依年報整理的意見,
              和 Morningstar 的護城河評等無關。護城河強不代表股價會漲;競爭條件也會隨時間改變。
            </p>
          </Section>

          <Section title="資料來源" hint={`依據 ${profile.source_year} 年度年報整理`}>
            {profile.sources.length === 0 ? (
              <p><Empty>沒有列出來源</Empty></p>
            ) : (
              <ol className="list-decimal space-y-1 pl-5">
                {profile.sources.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>
            )}
          </Section>
        </>
      )}
    </div>
  );
}
