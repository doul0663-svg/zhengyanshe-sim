'use client';

import { OrdersTable } from '@/components/OrdersTable';
import { useAccount, useOrders } from '@/lib/hooks';

export default function OrdersPage() {
  const acct = useAccount();
  const orders = useOrders(acct.accountId, { limit: 200 });

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">委託紀錄</h1>
      <div className="card p-5">
        {orders.data === undefined ? (
          <p className="text-ink-faint">載入中…</p>
        ) : orders.data.length === 0 ? (
          <p className="text-sm text-ink-soft">還沒有任何委託。到個股頁送出第一筆委託吧。</p>
        ) : (
          <OrdersTable orders={orders.data} showReason onChanged={orders.reload} />
        )}
      </div>
    </div>
  );
}
