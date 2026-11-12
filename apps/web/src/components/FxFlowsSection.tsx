'use client';

import { useMemo } from 'react';
import { FLOW_NAMES, FLOW_NOTE, FX_USDTWD } from '@zys/shared';
import { expectedTwDate } from '@/lib/expectedDate';
import { trendColor } from '@/lib/format';
import { latestOf, useFreshness } from '@/lib/useFreshness';
import { useMarketFlows, useUsdTwd } from '@/lib/useFxFlows';
import { DataCard } from './DataCard';
import { SeriesChart, type SeriesSpec } from './SeriesChart';

const yi = (v: number) => `${v >= 0 ? '+' : '−'}${(Math.abs(v) / 1e8).toLocaleString('zh-TW', { maximumFractionDigits: 1 })} 億`;

/** 新台幣匯率(美元兌新台幣)。數字變大 = 新台幣貶值。 */
export function FxCard() {
  const { data, error } = useUsdTwd();
  const fresh = useFreshness();
  const updatedAt = latestOf(fresh.data, 'commodities_daily');
  const last = data?.at(-1);
  const prev = data?.at(-2);
  const change = last && prev ? last.close - prev.close : null;
  const spec: SeriesSpec | null = data && data.length ? { id: 'usdtwd', kind: 'candle', label: '美元兌新台幣（紅漲綠跌：紅=新台幣貶值）', data: data.filter((b) => b.open !== null && b.high !== null && b.low !== null).map((b) => ({ time: b.date, open: b.open!, high: b.high!, low: b.low!, close: b.close })) } : null;
  const recent = (data ?? []).slice(-120);
  const chg: SeriesSpec | null = recent.length > 1 ? { id: 'usdtwd-chg', kind: 'bar', label: '每日變動（元，紅=新台幣貶值、綠=升值）', data: recent.slice(1).map((b, i) => ({ time: b.date, value: Math.round((b.close - recent[i]!.close) * 1000) / 1000 })) } : null;
  const hi = recent.length ? Math.max(...recent.map((b) => b.high ?? b.close)) : null;
  const lo = recent.length ? Math.min(...recent.map((b) => b.low ?? b.close)) : null;
  return (
    <DataCard title="新台幣匯率（美元兌新台幣）" fold="closed" foldId="fx" summary={last ? <><b className="num text-body font-medium text-ink">{last.close.toFixed(2)}</b>{change !== null && change !== 0 && <span className={`num ${trendColor(change)}`}> {change > 0 ? "▲" : "▼"}{Math.abs(change).toFixed(2)}</span>}</> : undefined} dataDate={last?.date ?? null} updatedAt={updatedAt} expectedDate={undefined} source={FX_USDTWD.source} note={FX_USDTWD.note}>
      {error ? (
        <p className="text-sm text-warn">匯率載入失敗：{error}</p>
      ) : (
        <>
          <div className="mb-2 flex items-baseline gap-3">
            <span className={`num text-2xl font-medium ${trendColor(change)}`}>{last ? last.close.toFixed(3) : '—'}</span>
            <span className={`num text-sm ${trendColor(change)}`}>{change !== null && prev ? `${change >= 0 ? '+' : '−'}${Math.abs(change).toFixed(3)}(${change >= 0 ? '+' : '−'}${Math.abs((change / prev.close) * 100).toFixed(2)}%)${change > 0 ? ' 新台幣貶值' : change < 0 ? ' 新台幣升值' : ''}` : ''}</span>
          </div>
          {spec ? <><SeriesChart bare tight title="美元兌新台幣" series={[spec]} height={360} />{chg && <SeriesChart bare tight title="每日變動" series={[chg]} height={200} />}{hi !== null && lo !== null && <p className="mt-2 text-xs text-ink-mute">近 {recent.length} 個交易日區間 {lo.toFixed(2)}–{hi.toFixed(2)},高低差 {(hi - lo).toFixed(2)} 元(約 {(((hi - lo) / lo) * 100).toFixed(1)}%)。匯率本來就是低波動商品，單日變動多在幾分錢，所以下方另畫每日變動，放大看漲跌。</p>}</> : <p className="text-sm text-ink-mute">尚無資料</p>}
        </>
      )}
    </DataCard>
  );
}

/** 外資與三大法人動向(全市場):每日買賣超金額與近 20 日累計。 */
export function FlowsCard() {
  const { data, error } = useMarketFlows();
  const fresh = useFreshness();
  const updatedAt = latestOf(fresh.data, 'market_flows');

  const view = useMemo(() => {
    if (!data || data.dates.length === 0) return null;
    const dates = data.dates;
    const net = (d: string, k: 'foreign' | 'trust') => data.by.get(d)?.[k]?.net ?? null;
    const sumLast = (k: 'foreign' | 'trust', n: number) => dates.slice(-n).reduce((a, d) => a + (net(d, k) ?? 0), 0);
    const last = dates.at(-1)!;
    const foreignBars: SeriesSpec = { id: 'foreign', kind: 'bar', label: '外資及陸資買賣超（億元）', data: dates.slice(-120).map((d) => ({ time: d, value: net(d, 'foreign') === null ? null : Math.round(net(d, 'foreign')! / 1e6) / 100 })) };
    const cum: SeriesSpec = {
      id: 'cum20',
      kind: 'line',
      label: '外資近 20 日累計（億元）',
      color: '#2f7fc1',
      data: dates.slice(-120).map((d, i, arr) => {
        const idx = dates.indexOf(d);
        const win = dates.slice(Math.max(0, idx - 19), idx + 1);
        return { time: arr[i]!, value: win.length === 20 ? Math.round(win.reduce((a, x) => a + (net(x, 'foreign') ?? 0), 0) / 1e6) / 100 : null };
      }),
    };
    return { last, row: data.by.get(last)!, foreignBars, cum, f5: sumLast('foreign', 5), f20: sumLast('foreign', 20), t20: sumLast('trust', 20) };
  }, [data]);

  return (
    <DataCard title="外資與法人動向（全市場買賣超）" fold="closed" foldId="flows" summary={view ? <>外資當日<br /><b className={`num text-body font-medium ${trendColor(view.row.foreign?.net)}`}>{view.row.foreign?.net === undefined ? "—" : yi(view.row.foreign.net)}</b></> : undefined} dataDate={view?.last ?? null} updatedAt={updatedAt} expectedDate={expectedTwDate(17)} source="臺灣證券交易所（三大法人買賣金額統計表）" note={FLOW_NOTE}>
      {error ? (
        <p className="text-sm text-warn">資料載入失敗：{error}（資料表可能尚未建立）</p>
      ) : !view ? (
        <p className="text-sm text-ink-mute">尚無資料（每個交易日收盤後約 16:40 起更新）</p>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
            {(['foreign', 'trust', 'dealer_self', 'dealer_hedge', 'total'] as const).map((k) => {
              const n = view.row[k]?.net;
              return (
                <div key={k}>
                  <p className="label">{FLOW_NAMES[k]}（當日）</p>
                  <p className={`num mt-0.5 text-lg font-medium ${trendColor(n)}`}>{n === undefined ? '—' : yi(n)}</p>
                </div>
              );
            })}
            <div>
              <p className="label">外資近 5 / 20 日累計</p>
              <p className="num mt-0.5 text-sm">
                <span className={trendColor(view.f5)}>{yi(view.f5)}</span> / <span className={trendColor(view.f20)}>{yi(view.f20)}</span>
              </p>
            </div>
          </div>
          <SeriesChart bare title="外資每日買賣超" series={[view.foreignBars]} height={190} />
          <SeriesChart bare title="外資近 20 日累計買賣超" series={[view.cum]} refLines={[{ value: 0, label: '0' }]} height={170} />
        </div>
      )}
    </DataCard>
  );
}
