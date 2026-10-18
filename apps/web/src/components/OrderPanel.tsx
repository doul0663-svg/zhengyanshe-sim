'use client';

import { useMemo, useState } from 'react';
import {
  isMarketHours,
  isValidTick,
  settlementAmount,
  taipeiParts,
  tickSize,
  validateLimitPrice,
} from '@zys/shared';
import { fmtInt, fmtMoney, fmtPrice, fmtShares } from '@/lib/format';
import type { Quote } from '@/lib/hooks';
import { supabase } from '@/lib/supabase/client';

const TAGS = ['技術面', '籌碼面', '基本面', '消息面', '其他'];

interface Props {
  code: string;
  isEtf: boolean;
  quote: Quote | undefined;
  accountId: string | null;
  cash: number;
  heldQty: number;
  onPlaced: () => void;
}

/** 委託單:上半是買賣條件,下半是交易理由(選填,送出後也能在委託紀錄補寫)。 */
export function OrderPanel({ code, isEtf, quote, accountId, cash, heldQty, onPlaced }: Props) {
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [type, setType] = useState<'limit' | 'market'>('limit');
  const [qty, setQty] = useState('1000');
  const [limit, setLimit] = useState('');
  const [reason, setReason] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const qtyNum = Number(qty);
  const limitNum = Number(limit);
  const refPrice = type === 'limit' && limitNum > 0 ? limitNum : (quote?.price ?? quote?.ask_prices[0] ?? null);

  const open = isMarketHours(taipeiParts());

  const limitCheck = useMemo(() => {
    if (type !== 'limit') return null;
    if (!limit) return '請輸入限價';
    if (!(limitNum > 0)) return '限價需大於 0';
    if (!isValidTick(limitNum)) return `不符合升降單位(此價位每檔 ${tickSize(limitNum)} 元)`;
    if (quote?.limit_up != null && quote.limit_down != null) {
      const r = validateLimitPrice(limitNum, quote.limit_up, quote.limit_down, isValidTick);
      if (!r.ok) return r.reason;
    }
    return null;
  }, [type, limit, limitNum, quote]);

  const qtyCheck = !Number.isInteger(qtyNum) || qtyNum < 1 ? '股數需為 1 以上的整數' : null;

  const est = refPrice && !qtyCheck ? settlementAmount(side, refPrice, qtyNum, isEtf) : null;
  const sideCheck =
    side === 'buy' && est && est.net > cash
      ? `現金不足(需要約 ${fmtMoney(est.net)})`
      : side === 'sell' && !qtyCheck && qtyNum > heldQty
        ? `持股不足(目前持有 ${fmtInt(heldQty)} 股)`
        : null;

  const blocker = !accountId
    ? '帳戶載入中'
    : qtyCheck || limitCheck || sideCheck;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (blocker) return;
    setBusy(true);
    setError(null);
    setDone(null);
    const { error } = await supabase.rpc('place_order', {
      p_account: accountId,
      p_code: code,
      p_side: side,
      p_type: type,
      p_quantity: qtyNum,
      p_limit_price: type === 'limit' ? limitNum : null,
      p_reason: reason.trim() || null,
      p_tags: tags,
    });
    setBusy(false);
    if (error) {
      setError(error.message);
      return;
    }
    setDone(
      (open ? '委託已送出,成交後會更新在持股與委託紀錄。' : '委託已送出,將保留到下一個交易日 09:00 開始撮合。') +
        (reason.trim() ? '' : ' 交易理由可以之後在委託紀錄補寫。'),
    );
    setReason('');
    setTags([]);
    onPlaced();
  }

  const accent = side === 'buy' ? 'text-up' : 'text-down';

  return (
    <form onSubmit={submit} className="card overflow-hidden">
      <div className="flex items-center justify-between bg-brand px-4 py-2.5 text-white">
        <span className="font-serif font-bold">委託單</span>
        <span className="num text-xs opacity-80">{code}</span>
      </div>

      <div className="space-y-4 p-4">
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="買賣別">
          {(['buy', 'sell'] as const).map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={side === s}
              onClick={() => setSide(s)}
              className={`rounded-md border py-2 text-sm font-medium ${
                side === s
                  ? s === 'buy'
                    ? 'border-up bg-up text-white'
                    : 'border-down bg-down text-white'
                  : 'border-line bg-white text-ink-soft hover:bg-paper'
              }`}
            >
              {s === 'buy' ? '買進' : '賣出'}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2 text-sm">
          {(['limit', 'market'] as const).map((t) => (
            <label key={t} className={`flex cursor-pointer items-center justify-center rounded-md border py-1.5 ${type === t ? 'border-brand bg-blue-50 text-brand' : 'border-line text-ink-soft'}`}>
              <input type="radio" className="sr-only" checked={type === t} onChange={() => setType(t)} />
              {t === 'limit' ? '限價單' : '市價單'}
            </label>
          ))}
        </div>

        {type === 'limit' && (
          <div>
            <label className="mb-1 block text-xs text-ink-soft">限價(元)</label>
            <input className="input num" inputMode="decimal" value={limit} onChange={(e) => setLimit(e.target.value)} placeholder={quote?.price ? fmtPrice(quote.price) : ''} />
            {quote?.limit_up != null && (
              <p className="mt-1 text-xs text-ink-faint">
                可輸入範圍 {fmtPrice(quote.limit_down)} ~ {fmtPrice(quote.limit_up)}
              </p>
            )}
            {limitCheck && limit && <p className="mt-1 text-xs text-up">{limitCheck}</p>}
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs text-ink-soft">股數</label>
          <input className="input num" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ''))} />
          <div className="mt-1.5 flex items-center justify-between text-xs text-ink-faint">
            <span>{!qtyCheck ? fmtShares(qtyNum) : qtyCheck}</span>
            <span className="flex gap-1">
              {[1000, 5000, 10000].map((n) => (
                <button key={n} type="button" onClick={() => setQty(String(n))} className="rounded border border-line px-1.5 py-0.5 hover:bg-paper">
                  {n / 1000} 張
                </button>
              ))}
            </span>
          </div>
        </div>

        <dl className="space-y-1 rounded-md bg-paper px-3 py-2 text-xs">
          <Row k="可用現金" v={fmtMoney(cash)} />
          {side === 'sell' && <Row k="可賣持股" v={`${fmtInt(heldQty)} 股`} />}
          {est && (
            <>
              <Row k="預估成交金額" v={fmtMoney(est.gross)} />
              <Row k="手續費" v={fmtMoney(est.fee)} />
              {side === 'sell' && <Row k="證交稅" v={fmtMoney(est.tax)} />}
              <Row k={side === 'buy' ? '預估支出' : '預估收入'} v={fmtMoney(est.net)} strong cls={accent} />
            </>
          )}
        </dl>
        {sideCheck && <p className="text-xs text-up">{sideCheck}</p>}

        <div className="perforation -mx-4" aria-hidden />

        <div>
          <label className="mb-1 flex items-baseline justify-between text-xs text-ink-soft">
            <span>
              交易理由 <span className="text-ink-faint">選填,也可以事後補寫</span>
            </span>
          </label>
          <textarea
            className="input min-h-24 resize-y"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="為什麼現在買 / 賣?依據什麼訊號?預期怎麼走、什麼情況會認錯?(可留白)"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {TAGS.map((t) => {
              const on = tags.includes(t);
              return (
                <button
                  key={t}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setTags(on ? tags.filter((x) => x !== t) : [...tags, t])}
                  className={`rounded-full border px-2.5 py-0.5 text-xs ${on ? 'border-brand bg-blue-50 text-brand' : 'border-line text-ink-soft hover:bg-paper'}`}
                >
                  {t}
                </button>
              );
            })}
          </div>
        </div>

        {!open && (
          <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
            目前非盤中時段。委託會保留到下一個交易日 09:00 開始撮合。
          </p>
        )}
        {error && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-up">{error}</p>}
        {done && <p role="status" className="rounded-md bg-blue-50 px-3 py-2 text-sm text-brand">{done}</p>}

        <button className={`btn w-full text-white ${side === 'buy' ? 'bg-up hover:bg-red-700' : 'bg-down hover:bg-green-800'}`} disabled={busy || !!blocker}>
          {busy ? '送出中…' : `送出${side === 'buy' ? '買進' : '賣出'}委託`}
        </button>
      </div>
    </form>
  );
}

function Row({ k, v, strong, cls = '' }: { k: string; v: string; strong?: boolean; cls?: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-ink-faint">{k}</dt>
      <dd className={`num ${strong ? 'font-medium' : ''} ${cls}`}>{v}</dd>
    </div>
  );
}
