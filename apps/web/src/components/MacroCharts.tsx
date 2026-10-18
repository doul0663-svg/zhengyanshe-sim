'use client';

import { useMemo } from 'react';
import { useMacroSeries } from '@/lib/useMacroSeries';
import { SeriesChart, type SeriesSpec } from './SeriesChart';

// 月資料用該月 1 號當作圖上的時間點;FOMC 用決策日
const toTime = (ref: string) => (ref.length === 7 ? `${ref}-01` : ref);
const COLOR = '#2f7fc1';
const REF_ZERO = [{ value: 0, label: '0' }];

/** 美國非農、失業率、CPI、FOMC 利率的歷史走勢圖(資料來自 BLS 與聯準會聲明稿)。 */
export function MacroCharts() {
  const { data, error } = useMacroSeries();

  const charts = useMemo(() => {
    if (!data) return null;
    const line = (id: string, label: string, pts: { ref: string; value: number }[]): SeriesSpec => ({ id, kind: 'line', label, color: COLOR, data: pts.map((p) => ({ time: toTime(p.ref), value: p.value })) });
    const bar = (id: string, label: string, pts: { ref: string; value: number }[]): SeriesSpec => ({ id, kind: 'bar', label, data: pts.map((p) => ({ time: toTime(p.ref), value: p.value })) });
    return {
      nfp: bar('nfp', '非農就業人數變動(千人)', data.nfp),
      unrate: line('unrate', '失業率(%)', data.unrate),
      cpiYoy: line('cpi_yoy', 'CPI 年增率(%)', data.cpi_yoy),
      cpiCore: line('cpi_core', '核心 CPI 年增率(%)', data.cpi_core),
      fomc: line('fomc', '聯邦資金利率目標區間上限(%)', data.fomc),
      empty: Object.values(data).every((a) => a.length === 0),
    };
  }, [data]);

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-bold">美國經濟數據走勢</h2>
      {error && <p className="text-sm text-amber-700">資料載入失敗:{error}</p>}
      {!charts ? (
        <p className="text-sm text-ink-faint">載入中…</p>
      ) : charts.empty ? (
        <p className="text-sm text-ink-faint">尚無歷史資料</p>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          <SeriesChart title="非農就業人數變動" series={[charts.nfp]} refLines={REF_ZERO} height={200} note="當月就業人數減前一月,單位千人;BLS 之後會修正過去的數字,圖上為目前最新值。" />
          <SeriesChart title="失業率" series={[charts.unrate]} height={200} />
          <SeriesChart title="CPI 年增率" series={[charts.cpiYoy]} height={200} note="未季調 CPI 對去年同月的變動。" />
          <SeriesChart title="核心 CPI 年增率" series={[charts.cpiCore]} height={200} note="不含食品與能源的 CPI(未季調)對去年同月的變動,常被用來觀察較不受價格波動影響的物價趨勢。" />
          {charts.fomc.data.length > 0 && <SeriesChart title="FOMC 利率(目標區間上限)" series={[charts.fomc]} height={200} note="每一點是一次會議的決策結果,取自聯準會聲明稿;2026 年各次會議。" />}
        </div>
      )}
      <p className="text-xs text-ink-faint">這些圖只呈現歷史數字,不代表對市場方向的判斷。</p>
    </section>
  );
}
