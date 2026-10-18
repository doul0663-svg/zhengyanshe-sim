'use client';

import { useMemo } from 'react';
import { PCR_NOTE } from '@zys/shared';
import { useMarketHistory } from '@/lib/useMarketHistory';
import { SeriesChart, type SeriesSpec } from './SeriesChart';

const COLORS = { night: '#7c4dcc', pcrVol: '#2f7fc1', pcrOi: '#e08a1e', foreign: '#2f7fc1', trust: '#e08a1e', dealer: '#8e44ad' };
const REF_PCR = [{ value: 1, label: '1.0' }];
const REF_ZERO = [{ value: 0, label: '0' }];

/** 台指期日夜盤、Put/Call Ratio、三大法人期貨未平倉淨部位的走勢圖。 */
export function MarketCharts() {
  const { data, error } = useMarketHistory();

  const charts = useMemo(() => {
    if (!data) return null;
    const day = data.futures.filter((r) => r.session === 'day' && r.open != null && r.high != null && r.low != null && r.close != null);
    const night = data.futures.filter((r) => r.session === 'night' && r.close != null);
    const futures: SeriesSpec[] = [
      { id: 'day', kind: 'candle', label: '日盤 K 線', data: day.map((r) => ({ time: r.trade_date, open: r.open!, high: r.high!, low: r.low!, close: r.close! })) },
      { id: 'night', kind: 'line', label: '夜盤收盤', color: COLORS.night, data: night.map((r) => ({ time: r.trade_date, value: r.close })) },
    ];
    const pcr: SeriesSpec[] = [
      { id: 'pcrVol', kind: 'line', label: '成交量比', color: COLORS.pcrVol, data: data.pcr.map((r) => ({ time: r.trade_date, value: r.pcr_volume })) },
      { id: 'pcrOi', kind: 'line', label: '未平倉比', color: COLORS.pcrOi, data: data.pcr.map((r) => ({ time: r.trade_date, value: r.pcr_oi })) },
    ];
    const inst = (['foreign', 'trust', 'dealer'] as const).map(
      (k): SeriesSpec => ({
        id: k,
        kind: 'line',
        label: k === 'foreign' ? '外資' : k === 'trust' ? '投信' : '自營商',
        color: COLORS[k],
        data: data.inst.filter((r) => r.investor === k).map((r) => ({ time: r.trade_date, value: r.net_oi })),
      }),
    );
    return { futures, pcr, inst, count: day.length };
  }, [data]);

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-bold">走勢圖</h2>
      {error && <p className="text-sm text-amber-700">圖表資料載入失敗:{error}</p>}
      {!charts ? (
        <p className="text-sm text-ink-faint">載入中…</p>
      ) : charts.count === 0 ? (
        <p className="text-sm text-ink-faint">尚無歷史資料</p>
      ) : (
        <>
          <SeriesChart title="台指期近月 日盤 K 線與夜盤收盤" series={charts.futures} note="日盤以 K 線(紅漲綠跌)顯示,夜盤只有收盤價所以用折線;夜盤的日期歸屬為開盤當天。" />
          <SeriesChart title="選擇權 Put/Call Ratio" series={charts.pcr} refLines={REF_PCR} note={PCR_NOTE} />
          <SeriesChart title="三大法人 台指期未平倉淨部位(口)" series={charts.inst} refLines={REF_ZERO} note="淨部位 = 多方未平倉 − 空方未平倉,正數代表淨多、負數代表淨空;只是部位描述,不是進出場訊號。" />
        </>
      )}
    </section>
  );
}
