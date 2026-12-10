import type { Signal } from '@zys/shared';
import { fmtYmd } from '@/lib/format';

const DIR: Record<Signal['direction'], { bar: string; chip: string }> = {
  偏多: { bar: 'bg-up', chip: 'chip-up' },
  偏空: { bar: 'bg-down', chip: 'chip-down' },
  中性: { bar: 'bg-ink-faint', chip: 'chip-neutral' },
};
/** 方向符號:紅綠之外再給一個形狀線索,色盲也能分辨 */
const SYM: Record<Signal['direction'], string> = { 偏多: '▲', 偏空: '▼', 中性: '－' };

/** 訊號卡片:方向色塊 + 強度 + 為什麼這樣判斷 + 這個訊號的限制。台股慣例:偏多紅、偏空綠。 */
export function SignalCards({ signals, date, title = '技術面訊號' }: { signals: Signal[]; date: string | null; title?: string }) {
  const sorted = [...signals].sort((a, b) => b.strength - a.strength);
  const count = (d: Signal['direction']) => signals.filter((s) => s.direction === d).length;

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">{title}</h2>
        <p className="text-xs text-ink-mute">
          {date ? `依 ${fmtYmd(date)} 收盤資料計算` : '尚無資料'} · 偏多 {count('偏多')} · 偏空 {count('偏空')} · 中性 {count('中性')}
        </p>
      </div>

      {sorted.length === 0 ? (
        <div className="card p-5 text-sm text-ink-soft">
          {date ? '這一天沒有觸發任何訊號，代表各項指標都沒有出現明確的穿越或極端值。' : '還沒有計算結果，收盤後會自動更新。'}
        </div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 md:[&>*:last-child:nth-child(odd)]:col-span-2">
          {sorted.map((s) => (
            <li key={s.key} className="card flex overflow-hidden">
              <div className={`w-1.5 shrink-0 ${DIR[s.direction].bar}`} aria-hidden />
              <div className="min-w-0 flex-1 space-y-2 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-sans text-sm font-bold">{s.name}</h3>
                  <span className={DIR[s.direction].chip}>
                    {SYM[s.direction]} {s.direction}
                  </span>
                  <span className="ml-auto text-xs text-ink-mute" aria-label={`強度 ${s.strength} / 3`}>
                    強度 {'●'.repeat(s.strength)}
                    <span className="text-line">{'●'.repeat(3 - s.strength)}</span>
                  </span>
                </div>
                <p className="text-sm leading-relaxed text-ink-soft">{s.explanation}</p>
                <p className="border-t border-line pt-2 text-xs leading-relaxed text-ink-mute">
                  <span className="font-medium text-warn">限制：</span>
                  {s.limitation}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-ink-mute">
        訊號只描述指標目前的狀態，不是買賣建議。單一指標容易出現誤判，請搭配趨勢、成交量與其他面向一起判斷。
      </p>
    </section>
  );
}
