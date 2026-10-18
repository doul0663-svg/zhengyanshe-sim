'use client';

import Link from 'next/link';
import { MOAT_SOURCES, type CompanyProfile, type MoatLevel } from '@zys/shared';

const LEVEL: Record<MoatLevel, string> = {
  強: 'bg-up text-white', // 沿用台股顏色:紅=強、綠=弱(只表示護城河強弱的分析意見,不代表股價漲跌)
  中: 'bg-blue-100 text-brand',
  弱: 'bg-down text-white',
  無: 'bg-paper text-ink-faint',
};

/** [1][2] 來源編號:對應頁面最下方的來源列表 */
function Refs({ src }: { src?: number[] }) {
  if (!src?.length) return null;
  return (
    <sup className="ml-1 space-x-0.5 text-[10px] text-brand">
      {src.map((n) => (
        <a key={n} href={`#src-${n}`} className="hover:underline" aria-label={`來源 ${n + 1}`}>
          [{n + 1}]
        </a>
      ))}
    </sup>
  );
}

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

/** 公司概況的內容呈現(純顯示,不含審核狀態與按鈕)。 */
export function CompanyProfileView({ profile, knownCodes }: { profile: CompanyProfile; knownCodes?: Set<string> }) {
  const moatByKey = new Map(profile.moat.map((m) => [m.key, m]));
  return (
    <div className="space-y-5">
      <Section title="所屬集團與母子公司">
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[7rem_1fr]">
          <dt className="label">所屬集團</dt>
          <dd>{profile.group_name ?? <span className="text-ink-faint">查無所屬特定集團</span>}</dd>
          <dt className="label">母公司/控股股東</dt>
          <dd>{profile.parent ?? <span className="text-ink-faint">查無</span>}</dd>
        </dl>
        {profile.subsidiaries.length > 0 && (
          <div>
            <p className="label mb-1.5">重要子公司、孫公司與轉投資</p>
            <ul className="divide-y divide-line rounded-md border border-line">
              {profile.subsidiaries.map((s) => (
                <li key={s.name} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-3 py-2">
                  <span className="font-medium">{s.name}</span>
                  <span className="text-ink-soft">{s.relation}</span>
                  {s.note && <span className="text-xs text-ink-faint">{s.note}</span>}
                  <Refs src={s.src} />
                </li>
              ))}
            </ul>
          </div>
        )}
      </Section>

      <Section title="產業地位與核心產品">
        <div>
          <p className="label mb-1">核心產品與技術</p>
          <p>{profile.core_products}</p>
        </div>
        <div>
          <p className="label mb-1">在產業中的地位</p>
          <p>{profile.industry_position}</p>
        </div>
      </Section>

      <Section title="主要競爭者" hint="依競爭面向列出,不代表排名">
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
                    {c.code && knownCodes?.has(c.code) ? (
                      <Link href={`/stock/${c.code}`} className="text-brand hover:underline">
                        {c.name}
                      </Link>
                    ) : (
                      c.name
                    )}
                    {c.code && <span className="num ml-1.5 text-xs font-normal text-ink-faint">{c.code}</span>}
                    {c.red_chain && (
                      <span className="ml-1.5 rounded border border-red-300 bg-red-50 px-1.5 py-0.5 text-xs font-normal text-red-700" title="中國大陸業者(含國營企業)">
                        紅色供應鏈
                      </span>
                    )}
                  </td>
                  <td className="pr-3 text-ink-soft">{c.dimension}</td>
                  <td className="text-ink-soft">
                    {c.note}
                    <Refs src={c.src} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {profile.competitors.some((c) => c.red_chain) && (
          <p className="mt-2 text-xs text-ink-faint">「紅色供應鏈」標示的是中國大陸業者(含國營企業),只說明競爭者的背景,不代表任何優劣評價。</p>
        )}
      </Section>

      <Section title="護城河" hint="以五種常見來源分析;強弱是分析意見,不是事實。顏色沿用台股慣例:紅=強、綠=弱,不代表股價漲跌">
        <ul className="divide-y divide-line rounded-md border border-line">
          {MOAT_SOURCES.map((s) => {
            const m = moatByKey.get(s.key);
            return (
              <li key={s.key} className="flex gap-4 p-3">
                <div className="flex w-28 shrink-0 flex-col items-start gap-1.5">
                  <span className="font-bold">{s.name}</span>
                  {m && <span className={`rounded px-2 py-0.5 text-xs font-medium ${LEVEL[m.level]}`}>{m.level}</span>}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-xs text-ink-faint">{s.desc}</p>
                  {m && (
                    <p>
                      {m.reason}
                      <Refs src={m.src} />
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        <p className="rounded-md bg-paper px-3 py-2">{profile.moat_summary}</p>
        <p className="text-xs leading-relaxed text-ink-faint">
          分析框架參考 Pat Dorsey《The Little Book That Builds Wealth》(Morningstar)提出的護城河來源。這裡的「強、中、弱、無」是本平台草稿的意見,
          和 Morningstar 的護城河評等無關。護城河強不代表股價會漲;競爭條件也會隨時間改變。
        </p>
      </Section>

      <Section title="資料來源">
        <ol className="list-decimal space-y-1 pl-5">
          {profile.sources.map((s, i) => (
            <li key={s.url} id={`src-${i}`} className="scroll-mt-24">
              <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">
                {s.title}
              </a>
              <span className="ml-2 text-xs text-ink-faint">查詢日期 {s.accessed}</span>
            </li>
          ))}
        </ol>
      </Section>
    </div>
  );
}
