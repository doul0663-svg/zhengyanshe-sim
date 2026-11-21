'use client';

import Link from 'next/link';
import type { CompanyBasic, CompanyProfileRow, CompanySubsidiary } from '@zys/shared';
import { fmtPct, fmtPrice, trendColor } from '@/lib/format';
import type { MarketInfo, ParentHolder } from '@/lib/useCompanyProfile';

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-bold">{title}</h2>
        {hint && <p className="text-body-sm leading-5 text-ink-mute">{hint}</p>}
      </div>
      <div className="mt-4 space-y-4 text-body leading-7">{children}</div>
    </section>
  );
}

const Empty = ({ children }: { children: React.ReactNode }) => <span className="text-ink-mute">{children}</span>;

const money = (v: number | null) => (v === null ? null : v >= 1e8 ? `${(v / 1e8).toLocaleString('zh-TW', { maximumFractionDigits: 2 })} 億元` : `${(v / 1e4).toLocaleString('zh-TW', { maximumFractionDigits: 0 })} 萬元`);

/** 市值(億元)→ 「4.17 兆元」或「3,201 億元」 */
const capText = (cap: number | null | undefined) => (cap == null ? '—' : cap >= 10_000 ? `${(cap / 10_000).toFixed(2)} 兆元` : `${cap.toLocaleString('zh-TW', { maximumFractionDigits: 0 })} 億元`);

function MarketCells({ m }: { m: MarketInfo | undefined }) {
  return (
    <>
      <td className="num pl-6 text-right">{m?.close != null ? fmtPrice(m.close) : '—'}</td>
      <td className={`num pl-6 text-right ${trendColor(m?.pct)}`}>{m?.pct != null ? fmtPct(m.pct) : '—'}</td>
      <td className="num whitespace-nowrap pl-6 text-right">{capText(m?.cap)}</td>
    </>
  );
}

/** 公司簡介的內容呈現(純顯示)。 */
export function CompanyProfileView({
  basic,
  profile,
  subs,
  parents = [],
  market,
  knownCodes,
}: {
  basic: CompanyBasic | null;
  profile: CompanyProfileRow | null;
  subs: CompanySubsidiary[];
  parents?: ParentHolder[];
  market: Map<string, MarketInfo>;
  knownCodes?: Set<string>;
}) {
  const link = (code: string | null | undefined, text: string) =>
    code && knownCodes?.has(code) ? (
      <Link href={`/stock/${code}`} className="text-brand hover:underline">
        {text}
      </Link>
    ) : (
      text
    );
  const self = basic ? market.get(basic.stock_id) : undefined;

  return (
    <div className="space-y-5">
      {basic && (
        <Section title="公司基本資料" hint="證交所、櫃買中心公開資料，每週同步">
          {self && (
            <div className="grid grid-cols-3 gap-3 sm:gap-4 rounded-md bg-paper px-4 py-3">
              <div>
                <p className="label">最新收盤價</p>
                <p className="num mt-0.5 whitespace-nowrap text-base font-medium sm:text-lg">{self.close != null ? fmtPrice(self.close) : '—'}</p>
              </div>
              <div>
                <p className="label">較前日</p>
                <p className={`num mt-0.5 whitespace-nowrap text-base font-medium sm:text-lg ${trendColor(self.pct)}`}>{self.pct != null ? fmtPct(self.pct) : '—'}</p>
              </div>
              <div>
                <p className="label">市值</p>
                <p className="num mt-0.5 whitespace-nowrap text-base font-medium sm:text-lg">{capText(self.cap)}</p>
              </div>
            </div>
          )}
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

      {(profile || subs.length > 0 || parents.length > 0) && (
        <Section title="子公司與轉投資" hint={`只列在證交所、櫃買上市櫃的公司${subs[0] ? `;依 ${subs[0].source_year} 年度合併財報附註整理` : ''}`}>
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[7rem_1fr]">
            <dt className="label">所屬集團</dt>
            <dd>{profile?.group_name ?? <Empty>查無所屬特定集團</Empty>}</dd>
          </dl>
          {parents.length > 0 && (
            <div className="rounded-md bg-paper px-4 py-3">
              <p className="label mb-1">母公司（持有本公司的上市櫃公司）</p>
              <ul className="space-y-1">
                {parents.map((p) => (
                  <li key={p.parent_id}>
                    {link(p.parent_id, p.name)}
                    <span className="num ml-1.5 text-body-sm text-ink-mute">{p.parent_id}</span>
                    <span className="ml-2 text-ink-soft">
                      {p.relation ?? ''}
                      {p.stake !== null ? `,持股 ${p.stake.toFixed(2)}%` : ''}
                    </span>
                    <span className="ml-2 text-body-sm text-ink-mute">依 {p.source_year} 年度財報</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {subs.length > 0 ? (
            <>
            {/* 手機:每家公司一個小區塊(名稱、關係與持股、收盤價漲跌幅市值),不用左右滑 */}
            <ul className="divide-y divide-line-soft sm:hidden">
              {subs.map((s) => {
                const m = s.sub_stock_id ? market.get(s.sub_stock_id) : undefined;
                return (
                  <li key={s.sub_name} className="py-3">
                    <p className="font-medium">
                      {link(s.sub_stock_id, s.sub_name)}
                      {s.sub_stock_id && <span className="num ml-1.5 text-body-sm font-normal text-ink-mute">{s.sub_stock_id}</span>}
                    </p>
                    {s.business && <p className="text-body-sm text-ink-mute">{s.business}</p>}
                    <p className="mt-0.5 text-body-sm text-ink-soft">
                      {s.relation ?? '—'}・持股 <span className="num">{s.stake === null ? '—' : `${s.stake.toFixed(2)}%`}</span>
                    </p>
                    <p className="num mt-0.5 flex flex-wrap gap-x-4 text-body-sm">
                      <span>收盤 {m?.close != null ? fmtPrice(m.close) : '—'}</span>
                      <span className={trendColor(m?.pct)}>{m?.pct != null ? fmtPct(m.pct) : '—'}</span>
                      <span className="whitespace-nowrap">市值 {capText(m?.cap)}</span>
                    </p>
                  </li>
                );
              })}
            </ul>
            <div className="scroll-x hidden sm:block">
              <table className="w-full min-w-[640px]">
                <thead>
                  <tr className="border-b border-line text-left text-body-sm leading-5 text-ink-mute">
                    <th className="py-2 font-normal">公司</th>
                    <th className="font-normal">關係</th>
                    <th className="pl-6 text-right font-normal">持股比例</th>
                    <th className="pl-6 text-right font-normal">收盤價</th>
                    <th className="pl-6 text-right font-normal">漲跌幅</th>
                    <th className="pl-6 text-right font-normal">市值</th>
                  </tr>
                </thead>
                <tbody>
                  {subs.map((s) => (
                    <tr key={s.sub_name} className="border-b border-line/60 align-top">
                      <td className="py-2 pr-3 font-medium">
                        {link(s.sub_stock_id, s.sub_name)}
                        {s.sub_stock_id && <span className="num ml-1.5 text-body-sm font-normal text-ink-mute">{s.sub_stock_id}</span>}
                        {s.business && <span className="block text-body-sm font-normal text-ink-mute">{s.business}</span>}
                      </td>
                      <td className="pr-3 text-ink-soft">{s.relation ?? '—'}</td>
                      <td className="num pl-6 text-right">{s.stake === null ? '—' : `${s.stake.toFixed(2)}%`}</td>
                      <MarketCells m={s.sub_stock_id ? market.get(s.sub_stock_id) : undefined} />
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          ) : (
            <p>
              <Empty>沒有可確認為上市櫃的子公司或轉投資（財報列出的台灣被投資公司，和證交所、櫃買的上市櫃名單比對後，都不在名單內）</Empty>
            </p>
          )}
        </Section>
      )}

      {profile && (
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
      )}

      {profile && (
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
      )}
    </div>
  );
}
