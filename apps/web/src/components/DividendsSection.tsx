'use client';

import { useEffect, useState } from 'react';
import { fmtYmd } from '@/lib/format';
import { supabase } from '@/lib/supabase/client';

interface Div {
  dividend_year: string;
  period: string;
  term: string;
  status: string | null;
  board_date: string | null;
  agm_date: string | null;
  cash: number | null;
  stock: number | null;
}
interface Notice {
  ex_date: string;
  kind: string | null;
  cash: number | null;
  stock_ratio: number | null;
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const money = (v: number | null) => (v === null ? '—' : v === 0 ? '0' : v.toLocaleString('zh-TW', { maximumFractionDigits: 4 }));
/** 面額 10 元:每股配 x 元 = 每千股配 x×100 股 */
const stockText = (v: number | null) => (v === null || v === 0 ? '無' : `每千股配 ${(v * 100).toLocaleString('zh-TW', { maximumFractionDigits: 2 })} 股`);
const taipeiToday = () => new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);

/** 個股「基本面」裡的折疊區:官方股利分派決議與除權除息預告。資料來源與限制寫在最下面。 */
export function DividendsSection({ code }: { code: string }) {
  const [rows, setRows] = useState<Div[] | null>(null);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    setRows(null);
    (async () => {
      const [d, n] = await Promise.all([
        supabase.from('dividends').select('dividend_year, period, term, status, board_date, agm_date, cash, stock').eq('code', code).order('dividend_year', { ascending: false }).order('term', { ascending: false }).limit(12),
        supabase.from('ex_dividend_notice').select('ex_date, kind, cash, stock_ratio').eq('code', code).order('ex_date', { ascending: false }).limit(3),
      ]);
      if (!alive) return;
      if (d.error) {
        setFailed(true);
        setRows([]);
        return;
      }
      setRows(((d.data ?? []) as Div[]).map((r) => ({ ...r, cash: num(r.cash), stock: num(r.stock) })));
      setNotices(((n.error ? [] : (n.data ?? [])) as Notice[]).map((r) => ({ ...r, cash: num(r.cash), stock_ratio: num(r.stock_ratio) })));
    })();
    return () => {
      alive = false;
    };
  }, [code]);

  const today = taipeiToday();
  return (
    <details className="card p-5 sm:p-6">
      <summary className="cursor-pointer select-none text-xl font-bold">
        股利與除權息
        {notices.some((n) => n.ex_date >= today) && <span className="ml-3 rounded bg-warn-soft px-2 py-0.5 align-middle text-sm font-medium text-warn">近期有除權息</span>}
      </summary>
      <div className="mt-4 space-y-4 text-body leading-7">
        {rows === null ? (
          <div className="h-16 skeleton" />
        ) : failed ? (
          <p className="text-ink-soft">股利資料還沒有啟用，請通知管理員。</p>
        ) : (
          <>
            {notices.length > 0 && (
              <div className="rounded-md bg-paper px-4 py-3">
                <p className="label mb-1">除權除息預告（官方）</p>
                <ul className="space-y-1">
                  {notices.map((n) => (
                    <li key={n.ex_date}>
                      <span className="num font-medium">{fmtYmd(n.ex_date)}</span>
                      <span className="ml-2">{n.kind ?? '除權息'}</span>
                      {n.cash !== null && n.cash > 0 && <span className="ml-2 text-ink-soft">現金股利 {money(n.cash)} 元</span>}
                      {n.stock_ratio !== null && n.stock_ratio > 0 && <span className="ml-2 text-ink-soft">配股 {stockText(n.stock_ratio)}</span>}
                      <span className="ml-2 text-body-sm text-ink-mute">{n.ex_date >= today ? '即將' : '已過'}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {rows.length > 0 ? (
              <>
              {/* 手機:每一期股利一個小區塊,不用左右滑 */}
              <ul className="divide-y divide-line-soft rounded-md border border-line/70 sm:hidden">
                {rows.map((r) => (
                  <li key={`${r.dividend_year}|${r.period}|${r.term}`} className="px-3 py-2.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <span>
                        {Number(r.dividend_year) + 1911} 年 {r.period}
                      </span>
                      <span className="num whitespace-nowrap font-medium">
                        {money(r.cash)}
                        <span className="ml-1 text-body-sm font-normal text-ink-mute">元／股</span>
                      </span>
                    </div>
                    <p className="mt-0.5 text-body-sm text-ink-soft">
                      配股 {stockText(r.stock)}・{r.status ?? '—'}
                    </p>
                    <p className="num text-body-sm text-ink-mute">
                      董事會 {r.board_date ? fmtYmd(r.board_date) : '—'}・股東會 {r.agm_date ? fmtYmd(r.agm_date) : '—'}
                    </p>
                  </li>
                ))}
              </ul>
              <div className="scroll-x hidden sm:block">
                <table className="w-full min-w-[560px]">
                  <thead>
                    <tr className="border-b border-line text-left text-body-sm leading-5 text-ink-mute">
                      <th className="py-2 font-normal">股利所屬</th>
                      <th className="text-right font-normal">現金股利（元／股）</th>
                      <th className="font-normal pl-4">配股</th>
                      <th className="font-normal">進度</th>
                      <th className="font-normal">董事會</th>
                      <th className="font-normal">股東會</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={`${r.dividend_year}|${r.period}|${r.term}`} className="border-b border-line/60">
                        <td className="py-2 pr-3">
                          {Number(r.dividend_year) + 1911} 年 {r.period}
                        </td>
                        <td className="num text-right font-medium">{money(r.cash)}</td>
                        <td className="pl-4 text-ink-soft">{stockText(r.stock)}</td>
                        <td className="text-ink-soft">{r.status ?? '—'}</td>
                        <td className="num text-ink-soft">{r.board_date ? fmtYmd(r.board_date) : '—'}</td>
                        <td className="num text-ink-soft">{r.agm_date ? fmtYmd(r.agm_date) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            ) : (
              notices.length === 0 && <p className="text-ink-soft">目前沒有這檔的股利資料（可能是上櫃公司、ETF，或公司尚未公布）。</p>
            )}
            <p className="text-body-sm leading-5 text-ink-mute">
              資料來源：證交所、櫃買中心公開資料，每個交易日收盤後更新。股利分派決議目前只涵蓋上市公司（上櫃公司請到公開資訊觀測站查詢）；現金股利為盈餘、法定盈餘公積與資本公積分配的合計；歷史資料從開始記錄的那天起累積，不是完整的歷年紀錄。這裡只呈現公司已公布的事實，不預測未來，也不構成買賣建議。
            </p>
          </>
        )}
      </div>
    </details>
  );
}
