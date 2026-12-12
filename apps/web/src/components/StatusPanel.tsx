import { summarizeStatuses, type IndicatorStatus } from '@zys/shared';
import { fmtYmd } from '@/lib/format';

const DIR: Record<IndicatorStatus['direction'], { chip: string; bar: string }> = {
  偏多: { chip: 'bg-up text-white', bar: 'bg-up' },
  偏空: { chip: 'bg-down text-white', bar: 'bg-down' },
  中性: { chip: 'bg-ink-faint text-white', bar: 'bg-ink-faint' },
};

const OVERALL_CLS = { 偏多: 'text-up', 偏空: 'text-down', 訊號分歧: 'text-ink-soft' } as const;

/** 一行摘要:各指標有幾項偏多、偏空、中性(用在報價分頁,點進技術面看細節)。 */
export function StatusStrip({ statuses, onMore, moreLabel = '看技術面詳細說明 →' }: { statuses: IndicatorStatus[]; onMore?: () => void; moreLabel?: string }) {
  if (statuses.length === 0) return null;
  const s = summarizeStatuses(statuses);
  return (
    <div className="card flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-sm">
      <span className="label">指標狀態</span>
      <span className={`font-medium ${OVERALL_CLS[s.overall]}`}>{s.overall}</span>
      <span className="text-ink-soft">
        <b className="text-up">{s.bull}</b> 偏多 · <b className="text-down">{s.bear}</b> 偏空 · {s.neutral} 中性
      </span>
      <span className="flex flex-wrap gap-1">
        {statuses.map((x) => (
          <span key={x.key} className={`whitespace-nowrap rounded px-1.5 py-0.5 text-xs ${DIR[x.direction].chip}`}>
            {x.name}
          </span>
        ))}
      </span>
      {onMore && (
        <button onClick={onMore} className="ml-auto text-xs text-brand hover:underline">
          {moreLabel}
        </button>
      )}
    </div>
  );
}

/** 各指標目前狀態的完整面板:每個指標一列,標出偏多/偏空/中性、目前數值、判斷原因與限制。 */
export function StatusPanel({ statuses, date, pendingDate = null, id }: { statuses: IndicatorStatus[]; date: string | null; pendingDate?: string | null; id?: string }) {
  if (statuses.length === 0) {
    return <div className="card p-5 text-sm text-ink-soft">歷史資料還不夠長，暫時無法判讀各指標（至少需要約 60 個交易日）。</div>;
  }
  const s = summarizeStatuses(statuses);
  return (
    <section id={id} className="scroll-mt-20 space-y-3">
      <div className="card p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-h2">各指標目前狀態</h2>
          {date && <p className="text-xs text-ink-mute">依 {fmtYmd(date)} 收盤資料</p>}
        </div>
        <p className="mt-2 text-sm text-ink-soft">
          {statuses.length} 項指標中：
          <b className="text-up">{s.bull} 項偏多</b>、<b className="text-down">{s.bear} 項偏空</b>、{s.neutral} 項中性。
          綜合來看{' '}
          <b className={OVERALL_CLS[s.overall]}>{s.overall === '訊號分歧' ? '各指標訊號分歧，沒有一致方向' : `指標傾向${s.overall}`}</b>。
        </p>
        {pendingDate && (
          <p className="mt-2 rounded-md border border-warn-line bg-warn-soft px-3 py-2 text-xs text-ink-soft">
            {fmtYmd(pendingDate)} 的收盤價已經進來，指標與訊號正在計算（通常幾分鐘內完成），完成後這裡和下方訊號會一起更新。
          </p>
        )}
      </div>

      <ul className="card divide-y divide-line">
        {statuses.map((x) => (
          <li key={x.key} className="flex flex-col gap-2 p-4 sm:flex-row sm:gap-4">
            {/* 手機：指標名與偏多偏空標籤在上、說明在下佔滿寬度；平板以上左右排 */}
            <div className="flex shrink-0 items-center gap-2 sm:w-24 sm:flex-col sm:items-start">
              <span className="text-sm font-bold">{x.name}</span>
              <span className={`rounded px-2 py-0.5 text-xs font-medium ${DIR[x.direction].chip}`}>
                {x.direction === '偏多' ? '▲ ' : x.direction === '偏空' ? '▼ ' : '－ '}
                {x.direction}
              </span>
            </div>
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="num text-xs text-ink-soft">{x.reading}</p>
              <p className="text-sm leading-relaxed">{x.explanation}</p>
              <p className="hidden text-xs leading-relaxed text-ink-mute sm:block">
                <span className="font-medium text-warn">限制：</span>
                {x.limitation}
              </p>
              <details className="text-xs leading-relaxed text-ink-mute sm:hidden">
                <summary className="cursor-pointer select-none font-medium text-warn">看限制</summary>
                <p className="mt-1">{x.limitation}</p>
              </details>
            </div>
          </li>
        ))}
      </ul>
      <p className="text-xs text-ink-mute">
        偏多、偏空只描述各指標目前站在哪一邊，不是買賣建議。指標彼此矛盾時要特別小心，多看幾個面向再下判斷。
      </p>
    </section>
  );
}
