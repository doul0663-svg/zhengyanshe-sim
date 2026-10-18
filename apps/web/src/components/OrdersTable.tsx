'use client';

import Link from 'next/link';
import { Fragment, useState } from 'react';
import { fmtDateTime, fmtInt, fmtPrice } from '@/lib/format';
import type { OrderRow } from '@/lib/hooks';
import { supabase } from '@/lib/supabase/client';

const STATUS: Record<OrderRow['status'], { label: string; cls: string }> = {
  pending: { label: '未成交', cls: 'bg-amber-50 text-amber-700' },
  filled: { label: '已成交', cls: 'bg-blue-50 text-brand' },
  cancelled: { label: '已取消', cls: 'bg-paper text-ink-soft' },
  expired: { label: '已失效', cls: 'bg-paper text-ink-soft' },
  rejected: { label: '已拒絕', cls: 'bg-red-50 text-up' },
};

export function OrdersTable({
  orders,
  showReason = false,
  onChanged,
}: {
  orders: OrderRow[];
  showReason?: boolean;
  onChanged?: () => void;
}) {
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [saveError, setSaveError] = useState<string | null>(null);

  async function cancel(id: string) {
    setCancelError(null);
    const { error } = await supabase.rpc('cancel_order', { p_order: id });
    if (error) setCancelError(error.message);
    onChanged?.();
  }

  async function saveReason(id: string) {
    setSaveError(null);
    const { error } = await supabase.rpc('update_order_reason', { p_order: id, p_reason: draft });
    if (error) {
      setSaveError(error.message);
      return;
    }
    setEditing(null);
    onChanged?.();
  }

  if (orders.length === 0) return null;

  return (
    <div>
      {(cancelError || saveError) && <p role="alert" className="mb-2 text-sm text-up">{cancelError ?? saveError}</p>}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-ink-faint">
              <th className="py-2 pr-3 font-normal">時間</th>
              <th className="pr-3 font-normal">股票</th>
              <th className="pr-3 font-normal">買賣</th>
              <th className="pr-3 text-right font-normal">價格</th>
              <th className="pr-3 text-right font-normal">股數</th>
              <th className="pr-3 font-normal">狀態</th>
              <th className="font-normal" />
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => {
              const st = STATUS[o.status];
              const price = o.status === 'filled' ? o.fill_price : o.limit_price;
              return (
                <Fragment key={o.id}>
                  <tr className="border-b border-line/60 align-top">
                    <td className="num whitespace-nowrap py-2 pr-3 text-ink-soft">{fmtDateTime(o.created_at)}</td>
                    <td className="pr-3">
                      <Link href={`/stock/${o.code}`} className="hover:text-brand">
                        <span className="num mr-1.5 text-ink-soft">{o.code}</span>
                        {o.stocks?.name}
                      </Link>
                    </td>
                    <td className={`pr-3 font-medium ${o.side === 'buy' ? 'text-up' : 'text-down'}`}>
                      {o.side === 'buy' ? '買進' : '賣出'}
                      <span className="ml-1 text-xs font-normal text-ink-faint">{o.type === 'market' ? '市價' : '限價'}</span>
                    </td>
                    <td className="num pr-3 text-right">{o.type === 'market' && o.status !== 'filled' ? '市價' : fmtPrice(price)}</td>
                    <td className="num pr-3 text-right">{fmtInt(o.quantity)}</td>
                    <td className="pr-3">
                      <span className={`rounded px-1.5 py-0.5 text-xs ${st.cls}`}>{st.label}</span>
                      {o.reject_reason && <span className="ml-2 text-xs text-up">{o.reject_reason}</span>}
                      {o.status === 'filled' && (
                        <span className="num ml-2 text-xs text-ink-faint">
                          費 {fmtInt(o.fee)}
                          {o.tax ? ` 稅 ${fmtInt(o.tax)}` : ''}
                        </span>
                      )}
                    </td>
                    <td className="text-right">
                      {o.status === 'pending' && (
                        <button onClick={() => cancel(o.id)} className="text-xs text-ink-faint hover:text-up">
                          取消
                        </button>
                      )}
                    </td>
                  </tr>
                  {showReason && (
                    <tr className="border-b border-line/60">
                      <td colSpan={7} className="pb-2 pt-0 text-xs text-ink-soft">
                        {editing === o.id ? (
                          <div className="space-y-2">
                            <textarea
                              className="input min-h-20 text-sm"
                              value={draft}
                              onChange={(e) => setDraft(e.target.value)}
                              placeholder="寫下當初的理由或事後的想法"
                              autoFocus
                            />
                            <div className="flex gap-3">
                              <button onClick={() => saveReason(o.id)} className="text-brand hover:underline">
                                儲存
                              </button>
                              <button onClick={() => setEditing(null)} className="text-ink-faint hover:text-ink">
                                取消
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <span className="text-ink-faint">交易理由:</span>
                            {o.tags.length > 0 && <span className="mr-2 text-brand">[{o.tags.join('、')}]</span>}
                            {o.reason ? o.reason : <span className="text-ink-faint">尚未填寫</span>}
                            <button
                              onClick={() => {
                                setEditing(o.id);
                                setDraft(o.reason ?? '');
                                setSaveError(null);
                              }}
                              className="ml-3 text-brand hover:underline"
                            >
                              {o.reason ? '修改' : '補寫理由'}
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
