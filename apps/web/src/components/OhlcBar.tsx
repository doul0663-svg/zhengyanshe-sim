import { fmtYmd } from '@/lib/format';
import type { Bar } from '@zys/shared';

const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
const f2 = (v: number) => v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 價格圖上方的資訊列(一般看盤軟體都有):日期、開高低收、漲跌與漲跌幅、成交量(張)。游標在哪根 K 棒就顯示哪根,離開圖表顯示最新一根。 */
export function OhlcBar({ bars, date }: { bars: Bar[]; date: string | null }) {
  if (bars.length === 0) return null;
  const hit = date ? bars.findIndex((b) => b.date === date) : -1;
  const i = hit >= 0 ? hit : bars.length - 1;
  const b = bars[i]!;
  const prev = bars[i - 1]?.close ?? null;
  const change = prev !== null ? b.close - prev : null;
  const pct = prev ? ((b.close / prev) - 1) * 100 : null;
  // 價格顏色以前一日收盤為基準(紅高於、綠低於),和一般看盤軟體一致
  const tone = (v: number) => (prev === null || v === prev ? 'text-ink' : v > prev ? 'text-up' : 'text-down');
  const wd = WEEK[new Date(`${b.date}T00:00:00Z`).getUTCDay()];
  // hide:手機版隱藏(上方大數字已有收盤與漲跌;游標移動時十字線旁也會顯示收盤價與漲跌幅)
  const Item = ({ k, v, cls = 'text-ink', hide = false }: { k: string; v: string; cls?: string; hide?: boolean }) => (
    <span className={`${hide ? 'hidden sm:inline-flex' : 'inline-flex'} items-baseline gap-1`}>
      <span className="text-ink-faint">{k}</span>
      <span className={`num ${cls}`}>{v}</span>
    </span>
  );
  return (
    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-line/60 py-2 pl-3 pr-20 text-xs" aria-label="K 線資訊">
      <span className="num font-medium text-ink">
        {fmtYmd(b.date)} <span className="font-normal text-ink-soft">週{wd}</span>
      </span>
      <Item k="開" v={f2(b.open)} cls={tone(b.open)} />
      <Item k="高" v={f2(b.high)} cls={tone(b.high)} />
      <Item k="低" v={f2(b.low)} cls={tone(b.low)} />
      <Item k="收" v={f2(b.close)} cls={tone(b.close)} hide />
      {change !== null && <Item k="漲跌" v={`${change >= 0 ? '+' : '−'}${f2(Math.abs(change))}`} cls={tone(b.close)} hide />}
      {pct !== null && <Item k="幅度" v={`${pct >= 0 ? '+' : '−'}${Math.abs(pct).toFixed(2)}%`} cls={tone(b.close)} hide />}
      {b.volume > 0 && <Item k="成交量" v={`${b.volume.toLocaleString('en-US')} 張`} />}
    </div>
  );
}
