import { fmtInt, fmtPrice } from '@/lib/format';
import type { Quote } from '@/lib/hooks';

/** 五檔報價:以長條呈現各檔掛單量的相對深度。賣方在上(綠),買方在下(紅)。 */
export function OrderBook({ quote }: { quote: Quote }) {
  const asks = quote.ask_prices.slice(0, 5).map((p, i) => ({ p, v: quote.ask_volumes[i] ?? 0 }));
  const bids = quote.bid_prices.slice(0, 5).map((p, i) => ({ p, v: quote.bid_volumes[i] ?? 0 }));
  const max = Math.max(1, ...asks.map((a) => a.v), ...bids.map((b) => b.v));

  const Row = ({ p, v, side }: { p: number; v: number; side: 'ask' | 'bid' }) => (
    <div className="relative flex items-center justify-between px-3 py-1 text-sm">
      <div
        className={`absolute inset-y-0.5 right-0 rounded-l ${side === 'ask' ? 'bg-down/10' : 'bg-up/10'}`}
        style={{ width: `${(v / max) * 100}%` }}
        aria-hidden
      />
      <span className="num relative">{fmtPrice(p)}</span>
      <span className="num relative text-ink-soft">{fmtInt(v)}</span>
    </div>
  );

  return (
    <div className="card overflow-hidden">
      <div className="flex justify-between border-b border-line bg-paper px-3 py-1.5 text-xs text-ink-faint">
        <span>價格</span>
        <span>委託量(張)</span>
      </div>
      {asks.length === 0 && bids.length === 0 ? (
        <p className="px-3 py-6 text-center text-sm text-ink-faint">目前沒有五檔掛單(非盤中或尚未開盤)</p>
      ) : (
        <>
          <p className="px-3 pt-1.5 text-xs text-down">委賣</p>
          {[...asks].reverse().map((a, i) => (
            <Row key={`a${i}`} {...a} side="ask" />
          ))}
          <div className="border-t border-line" />
          <p className="px-3 pt-1.5 text-xs text-up">委買</p>
          {bids.map((b, i) => (
            <Row key={`b${i}`} {...b} side="bid" />
          ))}
        </>
      )}
    </div>
  );
}
