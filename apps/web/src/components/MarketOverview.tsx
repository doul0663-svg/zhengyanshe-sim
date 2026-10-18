'use client';

import { MACRO_KINDS, PCR_NOTE, parseMacroEventKey } from '@zys/shared';
import { fmtInt, fmtSigned, trendColor } from '@/lib/format';
import { useMarketOverview, type FuturesRow, type InstRow, type MacroEvent, type MarketOverviewData } from '@/lib/useMarketOverview';

const taipei = (iso: string) =>
  new Date(iso).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false });

const INVESTOR_LABEL: Record<InstRow['investor'], string> = { foreign: '外資', trust: '投信', dealer: '自營商' };

function Shell({ title, source, children }: { title: string; source: string; children: React.ReactNode }) {
  return (
    <section className="card p-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-1">
        <h2 className="text-lg font-bold">{title}</h2>
        <span className="text-xs text-ink-faint">{source}</span>
      </div>
      {children}
    </section>
  );
}

/** 台股:台指期日夜盤、Put/Call Ratio、三大法人期貨未平倉。 */
export function TaiwanOverview() {
  const { data, error } = useMarketOverview();
  return (
    <Shell title="台股期貨與選擇權" source="資料來源:臺灣期貨交易所;時間為台北時間">
      {error && <p className="mb-3 text-sm text-amber-700">資料載入失敗:{error}</p>}
      {!data ? (
        <p className="text-sm text-ink-faint">載入中…</p>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          <FuturesBlock futures={data.futures} />
          <ChipsBlock data={data} />
        </div>
      )}
    </Shell>
  );
}

/** 美國:重大經濟數據的公布時間表與結果。 */
export function UsMacroOverview() {
  const { data, error } = useMarketOverview();
  return (
    <Shell title="美國重大經濟數據" source="資料來源:美國勞工統計局(BLS)、聯準會;時間為台北時間">
      {error && <p className="mb-3 text-sm text-amber-700">資料載入失敗:{error}</p>}
      {!data ? <p className="text-sm text-ink-faint">載入中…</p> : <MacroBlock events={data.events} />}
    </Shell>
  );
}

function FuturesBlock({ futures }: { futures: FuturesRow[] }) {
  const days = [...new Set(futures.map((r) => r.trade_date))].sort().reverse();
  const latest = days[0];
  const day = futures.find((r) => r.trade_date === latest && r.session === 'day');
  const night = futures.find((r) => r.trade_date === latest && r.session === 'night');
  const prevDay = futures.find((r) => r.trade_date === days[1] && r.session === 'day');
  const dayChg = day?.close != null && prevDay?.close != null ? day.close - prevDay.close : null;
  const nightChg = night?.close != null && day?.close != null ? night.close - day.close : null;

  return (
    <div>
      <h3 className="mb-2 text-sm font-medium text-ink-soft">台指期(近月)日夜盤{latest ? ` · ${latest}` : ''}</h3>
      {!day && !night ? (
        <p className="text-sm text-ink-faint">尚無資料</p>
      ) : (
        <dl className="grid grid-cols-2 gap-4 text-sm">
          <Session label="日盤 08:45–13:45" row={day} change={dayChg} changeNote="較前一日日盤" />
          <Session label="夜盤 15:00–次日 05:00" row={night} change={nightChg} changeNote="較同日日盤收盤" />
        </dl>
      )}
      <p className="mt-2 text-xs text-ink-faint">夜盤的交易日歸屬為開盤當天(例如 10/16 夜盤於 10/17 凌晨收盤)。</p>
    </div>
  );
}

function Session({ label, row, change, changeNote }: { label: string; row?: FuturesRow; change: number | null; changeNote: string }) {
  return (
    <div>
      <dt className="label">{label}</dt>
      <dd className={`num mt-0.5 text-xl font-medium ${trendColor(change)}`}>{row?.close != null ? fmtInt(row.close) : '—'}</dd>
      <dd className={`num text-xs ${trendColor(change)}`}>{change !== null ? `${fmtSigned(change, 0)} (${changeNote})` : ''}</dd>
      {row && (
        <dd className="num mt-1 text-xs text-ink-faint">
          高 {fmtInt(row.high)} / 低 {fmtInt(row.low)} · 量 {fmtInt(row.volume)}
        </dd>
      )}
    </div>
  );
}

function ChipsBlock({ data }: { data: MarketOverviewData }) {
  const pcr = data.pcr;
  const last = pcr[0];
  const prev = pcr[1];
  const avg5 = pcr.length >= 5 ? pcr.slice(0, 5).reduce((s, r) => s + (r.pcr_volume ?? 0), 0) / 5 : null;
  const instDate = data.inst[0]?.trade_date;
  const inst = data.inst.filter((r) => r.trade_date === instDate);

  return (
    <div>
      <h3 className="mb-2 text-sm font-medium text-ink-soft">選擇權 Put/Call Ratio{last ? ` · ${last.trade_date}` : ''}</h3>
      {!last ? (
        <p className="text-sm text-ink-faint">尚無資料</p>
      ) : (
        <dl className="grid grid-cols-3 gap-4 text-sm">
          <div>
            <dt className="label">成交量比</dt>
            <dd className="num mt-0.5 text-xl font-medium">{last.pcr_volume?.toFixed(2) ?? '—'}</dd>
            <dd className="num text-xs text-ink-faint">前日 {prev?.pcr_volume?.toFixed(2) ?? '—'}</dd>
          </div>
          <div>
            <dt className="label">未平倉比</dt>
            <dd className="num mt-0.5 text-xl font-medium">{last.pcr_oi?.toFixed(2) ?? '—'}</dd>
            <dd className="num text-xs text-ink-faint">前日 {prev?.pcr_oi?.toFixed(2) ?? '—'}</dd>
          </div>
          <div>
            <dt className="label">近 5 日成交量比平均</dt>
            <dd className="num mt-0.5 text-xl font-medium">{avg5 !== null ? avg5.toFixed(2) : '—'}</dd>
          </div>
        </dl>
      )}
      <p className="mt-1 text-xs text-ink-faint">{PCR_NOTE}</p>

      <h3 className="mb-2 mt-4 text-sm font-medium text-ink-soft">三大法人 台指期未平倉淨部位(口){instDate ? ` · ${instDate}` : ''}</h3>
      {inst.length === 0 ? (
        <p className="text-sm text-ink-faint">尚無資料</p>
      ) : (
        <dl className="grid grid-cols-3 gap-4 text-sm">
          {(['foreign', 'trust', 'dealer'] as const).map((k) => {
            const r = inst.find((x) => x.investor === k);
            return (
              <div key={k}>
                <dt className="label">{INVESTOR_LABEL[k]}</dt>
                <dd className={`num mt-0.5 font-medium ${trendColor(r?.net_oi)}`}>{r?.net_oi != null ? fmtSigned(r.net_oi, 0) : '—'}</dd>
                <dd className="num text-xs text-ink-faint">多 {fmtInt(r?.long_oi)} / 空 {fmtInt(r?.short_oi)}</dd>
              </div>
            );
          })}
        </dl>
      )}
    </div>
  );
}

const fmtVal = (v: number | null, unit: string | null, decimals: number) =>
  v === null ? '—' : `${decimals === 0 ? fmtInt(v) : v.toFixed(decimals)}${unit && unit !== '千人' ? unit : ''}`;

/** 實際值與前值相比:只顯示數字的升降,不判斷好壞或利多利空。 */
const diffText = (actual: number | null, previous: number | null, decimals: number) => {
  if (actual === null || previous === null) return '—';
  const d = actual - previous;
  if (Math.abs(d) < 10 ** -(decimals + 1)) return '持平';
  return `${d > 0 ? '+' : '−'}${decimals === 0 ? fmtInt(Math.abs(d)) : Math.abs(d).toFixed(decimals)}`;
};

function MacroBlock({ events }: { events: MacroEvent[] }) {
  const now = Date.now();
  const upcoming = events.filter((e) => new Date(e.release_at).getTime() > now - 3_600_000 && e.actual === null).slice(0, 8);
  const done = events.filter((e) => !upcoming.includes(e)).reverse().slice(0, 12);

  return (
    <div>
      <MacroTable title="即將公布" events={upcoming} empty="近期沒有排定的事件" />
      <MacroTable title="最近已公布(近一個月)" events={done} empty="尚無已公布的紀錄" />
      <p className="mt-2 text-xs text-ink-faint">
        「與前值比」只是實際值減前值的數字差,不代表利多或利空。非農單位為千人(「變動」指與前一月相比的增減);FOMC 欄位顯示聯邦資金利率目標區間的上限(例如區間 3.75–4.00% 顯示 4.00%)。市場共識預期值沒有可自動取得的免費公開來源,所以本表不提供。
      </p>
    </div>
  );
}

function MacroTable({ title, events, empty }: { title: string; events: MacroEvent[]; empty: string }) {
  return (
    <div className="mb-3">
      <p className="mb-1 text-xs text-ink-faint">{title}</p>
      {events.length === 0 ? (
        <p className="text-sm text-ink-faint">{empty}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-ink-faint">
                <th className="py-1.5 font-normal">時間</th>
                <th className="font-normal">事件</th>
                <th className="text-right font-normal">前值</th>
                <th className="text-right font-normal">實際</th>
                <th className="text-right font-normal">與前值比</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <MacroRow key={e.id} e={e} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function MacroRow({ e }: { e: MacroEvent }) {
  const kind = parseMacroEventKey(e.event_key)?.kind;
  const decimals = kind ? MACRO_KINDS[kind].decimals : 1;
  return (
    <tr className="border-b border-line/60">
      <td className="num py-2 pr-2 text-xs text-ink-soft">{taipei(e.release_at)}</td>
      <td>
        {e.importance >= 3 && (
          <span className="mr-1 text-amber-600" title="高重要性">
            ★
          </span>
        )}
        {e.title}
      </td>
      <td className="num text-right">{fmtVal(e.previous, e.unit, decimals)}</td>
      <td className="num text-right font-medium">{fmtVal(e.actual, e.unit, decimals)}</td>
      <td className="num text-right text-xs text-ink-soft">{diffText(e.actual, e.previous, decimals)}</td>
    </tr>
  );
}
