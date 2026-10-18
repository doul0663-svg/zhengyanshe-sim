import { runFomcRates, runFuturesUpdate, runMacroActuals, runMacroSeries, seedMacroEvents } from './market-overview';

/** 手動執行一次市場總覽更新(期貨資料 + 總經日程 + 實際值),用來測試或補資料。 */
const events = await seedMacroEvents();
console.log(`總經日程:${events} 筆(已存在的不會覆蓋)`);
const f = await runFuturesUpdate();
console.log(`期貨:台指期 ${f.bars} 筆、PCR ${f.pcr} 筆、法人 ${f.inst} 筆`);
const a = await runMacroActuals();
console.log(`總經實際值/前值更新:${a} 筆`);
const fo = await runFomcRates();
console.log('FOMC 利率/前值更新:' + fo + ' 筆');
const ms = await runMacroSeries(undefined, true);
console.log('總經歷史序列:' + ms + ' 筆');
