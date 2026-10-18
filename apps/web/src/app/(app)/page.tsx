'use client';

import Link from 'next/link';
import { OrdersTable } from '@/components/OrdersTable';
import { fmtInt, fmtMoney, fmtPct, fmtPrice, fmtSigned, trendColor } from '@/lib/format';
import { isStale, useAccount, useOrders, usePolling, usePositions, useQuotes } from '@/lib/hooks';
import { supabase } from '@/lib/supabase/client';

export default function DashboardPage() {
  const acct = useAccount();
  const positions = usePositions(acct.accountId);
  const pending = useOrders(acct.accountId, { pendingOnly: true });
  const codes = ['t00', ...(positions.data?.map((p) => p.code) ?? [])];
  const quotes = useQuotes(codes);

  // 上一個交易日的總資產,用來算「今日損益」
  const baseline = usePolling(
    async () => {
      const { data } = await supabase
        .from('equity_snapshots')
        .select('total_equity, date')
        .eq('account_id', acct.accountId!)
        .order('date', { ascending: false })
        .limit(1);
      return data?.[0] ? Number(data[0].total_equity) : null;
    },
    60_000,
    !!acct.accountId,
  );

  if (acct.loading) return <p className="text-ink-faint">載入中…</p>;
  if (acct.error)
    return (
      <div className="card p-6">
        <h2 className="text-lg font-bold">目前無法開始交易</h2>
        <p className="mt-2 text-sm text-ink-soft">{acct.error}。請聯絡幹部建立或開始賽季。</p>
      </div>
    );

  const q = quotes.data;
  const idx = q?.get('t00');
  const idxChange = idx?.price != null && idx.prev_close ? idx.price - idx.prev_close : null;

  const rows = (positions.data ?? []).map((p) => {
    const quote = q?.get(p.code);
    const price = quote?.price ?? quote?.prev_close ?? null;
    const value = price !== null ? price * p.quantity : null;
    const cost = p.avg_cost * p.quantity;
    const pnl = value !== null ? value - cost : null;
    return { ...p, price, value, pnl, pnlPct: pnl !== null && cost ? (pnl / cost) * 100 : null };
  });

  const cash = acct.cash ?? 0;
  const marketValue = rows.reduce((s, r) => s + (r.value ?? 0), 0);
  const equity = cash + marketValue;
  const initial = Number(acct.season?.initial_cash ?? 0);
  const totalReturn = initial ? ((equity - initial) / initial) * 100 : null;
  const base = baseline.data ?? initial;
  const todayPnl = equity - base;

  return (
    <div className="space-y-6">
      <section className="grid gap-4 md:grid-cols-[1fr_auto]">
        <div className="card p-5">
          <div className="flex items-baseline justify-between">
            <p className="label">總資產 · {acct.season?.name}</p>
            {isStale(idx) && <span className="text-xs text-amber-700">報價更新延遲</span>}
          </div>
          <p className="num mt-1 text-4xl font-medium">{fmtMoney(equity)}</p>
          <dl className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
            <Stat label="現金" value={fmtMoney(cash)} />
            <Stat label="持股市值" value={fmtMoney(marketValue)} />
            <Stat label="今日損益" value={fmtMoney(todayPnl)} cls={trendColor(todayPnl)} signed />
            <Stat label="累積報酬率" value={fmtPct(totalReturn)} cls={trendColor(totalReturn)} />
          </dl>
        </div>

        <div className="card min-w-56 p-5">
          <p className="label">加權指數</p>
          <p className={`num mt-1 text-2xl font-medium ${trendColor(idxChange)}`}>{fmtPrice(idx?.price)}</p>
          <p className={`num text-sm ${trendColor(idxChange)}`}>
            {fmtSigned(idxChange)}
            {idxChange !== null && idx?.prev_close ? `(${fmtPct((idxChange / idx.prev_close) * 100)})` : ''}
          </p>
          <p className="mt-2 text-xs text-ink-faint">
            {idx?.quote_time ? `更新 ${idx.quote_time}` : '尚無報價'}
          </p>
        </div>
      </section>

      <section className="card p-5">
        <h2 className="mb-3 text-lg font-bold">持股</h2>
        {rows.length === 0 ? (
          <p className="text-sm text-ink-soft">
            目前沒有持股。用上方搜尋列找一檔股票,看完報價後在下單面板寫下理由再送出委託。
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-ink-faint">
                  <th className="py-2 font-normal">股票</th>
                  <th className="text-right font-normal">股數</th>
                  <th className="text-right font-normal">均價</th>
                  <th className="text-right font-normal">現價</th>
                  <th className="text-right font-normal">市值</th>
                  <th className="text-right font-normal">損益</th>
                  <th className="text-right font-normal">損益率</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.code} className="border-b border-line/60">
                    <td className="py-2">
                      <Link href={`/stock/${r.code}`} className="hover:text-brand">
                        <span className="num mr-1.5 text-ink-soft">{r.code}</span>
                        {r.stocks?.name}
                      </Link>
                    </td>
                    <td className="num text-right">{fmtInt(r.quantity)}</td>
                    <td className="num text-right">{fmtPrice(r.avg_cost)}</td>
                    <td className="num text-right">{fmtPrice(r.price)}</td>
                    <td className="num text-right">{fmtInt(r.value)}</td>
                    <td className={`num text-right ${trendColor(r.pnl)}`}>{fmtSigned(r.pnl, 0)}</td>
                    <td className={`num text-right ${trendColor(r.pnlPct)}`}>{fmtPct(r.pnlPct)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card p-5">
        <h2 className="mb-3 text-lg font-bold">未成交委託</h2>
        {pending.data && pending.data.length > 0 ? (
          <OrdersTable orders={pending.data} onChanged={pending.reload} />
        ) : (
          <p className="text-sm text-ink-soft">沒有等待成交的委託。</p>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value, cls = '', signed }: { label: string; value: string; cls?: string; signed?: boolean }) {
  return (
    <div>
      <dt className="label">{label}</dt>
      <dd className={`num mt-0.5 ${cls}`}>{signed && !value.includes('-') && value !== 'NT$ 0' ? `+${value}` : value}</dd>
    </div>
  );
}
