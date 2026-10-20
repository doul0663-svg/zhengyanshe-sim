'use client';

import Link from 'next/link';
import type { CompanyBasic, CompanyProfileRow, CompanySubsidiary } from '@zys/shared';
import { fmtPct, fmtPrice, trendColor } from '@/lib/format';
import type { MarketInfo } from '@/lib/useCompanyProfile';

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

/** 市值(億元)→ 「4.17 兆元」或「3,201 億元」 */
const capText = (cap: number | null | undefined) => (cap == null ? '—' : cap >= 10_000 ? `${(cap / 10_000).toFixed(2)} 兆元` : `${cap.toLocaleString('zh-TW', { maximumFractionDigits: 0 })} 億元`);

function MarketCells({ m }: { m: MarketInfo | undefined }) {
  return (
    <>
      <td className="num text-right">{m?.close != null ? fmtPrice(m.close) : '—'}</td>
      <td className={`num text-right ${trendColor(m?.pct)}`}>{m?.pct != null ? fmtPct(m.pct) : '—'}</td>
      <td className="num text-right">{capText(m?.cap)}</td>
    </>
  );
}

/** 公司簡介的內容呈現(純顯示)。 */
export function CompanyProfileView({
  basic,
  profile,
  subs,
  market,
  peers,
  knownCodes,
}: {
  basic: CompanyBasic | null;
  profile: CompanyProfileRow | null;
  subs: CompanySubsidiary[];
  market: Map<string, MarketInfo>;
  peers: MarketInfo[];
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
        <Section title="公司基本資料" hint="證交所、櫃買中心公開資料,每週同步">
          {self && (
            <div className="grid grid-cols-3 gap-4 rounded-md bg-paper px-4 py-3">
              <div>
                <p className="label">最新收盤價</p>
                <p className="num mt-0.5 text-lg font-medium">{self.close != null ? fmtPrice(self.close) : '—'}</p>
              </div>
              <div>
                <p className="label">較前一交易日</p>
                <p className={`num mt-0.5 text-lg font-medium ${trendColor(self.pct)}`}>{self.pct != null ? fmtPct(self.pct) : '—'}</p>
              </div>
              <div>
                <p className="label">市值</p>
                <p className="num mt-0.5 text-lg font-medium">{capText(self.cap)}</p>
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

      {(profile || subs.length > 0) && (
        <Section title="子公司與轉投資" hint={`只列在證交所、櫃買上市櫃的公司${subs[0] ? `;依 ${subs[0].source_year} 年度合併財報附註整理` : ''}`}>
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[7rem_1fr]">
            <dt className="label">所屬集團</dt>
            <dd>{profile?.group_name ?? <Empty>查無所屬特定集團</Empty>}</dd>
          </dl>
          {subs.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px]">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-ink-faint">
                    <th className="py-2 font-normal">公司</th>
                    <th className="font-normal">關係</th>
                    <th className="text-right font-normal">持股比例</th>
                    <th className="text-right font-normal">收盤價</th>
                    <th className="text-right font-normal">漲跌幅</th>
                    <th className="text-right font-normal">市值</th>
                  </tr>
                </thead>
                <tbody>
                  {subs.map((s) => (
                    <tr key={s.sub_name} className="border-b border-line/60 align-top">
                      <td className="py-2 pr-3 font-medium">
                        {link(s.sub_stock_id, s.sub_name)}
                        {s.sub_stock_id && <span className="num ml-1.5 text-xs font-normal text-ink-faint">{s.sub_stock_id}</span>}
                        {s.business && <span className="block text-xs font-normal text-ink-faint">{s.business}</span>}
                      </td>
                      <td className="pr-3 text-ink-soft">{s.relation ?? '—'}</td>
                      <td className="num text-right">{s.stake === null ? '—' : `${s.stake.toFixed(2)}%`}</td>
                      <MarketCells m={s.sub_stock_id ? market.get(s.sub_stock_id) : undefined} />
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p>
              <Empty>沒有可確認為上市櫃的子公司或轉投資(財報列出的台灣被投資公司,和證交所、櫃買的上市櫃名單比對後,都不在名單內)</Empty>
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

      {peers.length > 0 && basic?.industry && (
        <Section title="同業" hint={`同為「${basic.industry}」的上市櫃公司,依市值排序前 10 名`}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px]">
              <thead>
                <tr className="border-b border-line text-left text-xs text-ink-faint">
                  <th className="py-2 font-normal">公司</th>
                  <th className="text-right font-normal">收盤價</th>
                  <th className="text-right font-normal">漲跌幅</th>
                  <th className="text-right font-normal">市值</th>
                </tr>
              </thead>
              <tbody>
                {peers.map((p) => (
                  <tr key={p.code} className="border-b border-line/60">
                    <td className="py-2 pr-3 font-medium">
                      {link(p.code, p.name)}
                      <span className="num ml-1.5 text-xs font-normal text-ink-faint">{p.code}</span>
                    </td>
                    <MarketCells m={p} />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-ink-faint">產業別是證交所、櫃買中心的分類,範圍可能很廣,同業不代表直接的競爭對手。市值 = 最新收盤價 × 已發行普通股數。</p>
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
