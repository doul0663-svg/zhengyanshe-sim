import { runHeatmapUpdate } from './heatmap-daily';

/** 手動更新一次全市場熱力圖(用來測試或補資料)。 */
const r = await runHeatmapUpdate();
console.log(r.ready ? `熱力圖已更新:${r.date},${r.count} 檔,法人資料${r.inst ? '已包含' : '尚未公布'}` : `來源沒有資料(${r.date ?? '無日期'})`);
