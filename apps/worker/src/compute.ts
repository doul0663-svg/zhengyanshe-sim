import { chartPatternSignals, chipSignals, computeIndicators, computeTargetPrice, fundamentalSignals, latestPatternSignals, technicalSignals, type Bar } from '@zys/shared';
import { loadChips } from './chips-data';
import { loadFundamentalInputs } from './fundamentals-data';
import { db } from './db';

const round = (n: number | null, d = 4) => (n === null ? null : Math.round(n * 10 ** d) / 10 ** d);
const KEEP_BARS = 400;

/** 讀出最近 KEEP_BARS 根日 K(由舊到新)。 */
export async function loadBars(code: string): Promise<Bar[]> {
  const { data, error } = await db
    .from('daily_bars')
    .select('date, open, high, low, close, volume')
    .eq('code', code)
    .order('date', { ascending: false })
    .limit(KEEP_BARS);
  if (error) throw new Error(`讀取 ${code} 日 K 失敗: ${error.message}`);
  return (data ?? [])
    .map((r) => ({
      date: r.date as string,
      open: Number(r.open),
      high: Number(r.high),
      low: Number(r.low),
      close: Number(r.close),
      volume: Number(r.volume),
    }))
    .reverse();
}

/** 重算某檔的全部指標,寫入 indicators_daily,並寫入最新一日的技術、K 線型態、價格形態、籌碼與基本面訊號,以及模型目標價。 */
export async function computeAndStore(code: string): Promise<{ bars: number; signals: number }> {
  const bars = await loadBars(code);
  if (bars.length === 0) return { bars: 0, signals: 0 };
  const ind = computeIndicators(bars);

  const rows = bars.map((b, i) => {
    const r = ind[i]!;
    return {
      code,
      date: b.date,
      ma5: round(r.ma5), ma10: round(r.ma10), ma20: round(r.ma20), ma60: round(r.ma60),
      dif: round(r.dif), dea: round(r.dea), macd_hist: round(r.macdHist),
      k: round(r.k), d: round(r.d),
      bb_upper: round(r.bbUpper), bb_mid: round(r.bbMid), bb_lower: round(r.bbLower),
      rsi14: round(r.rsi14),
      vol_ma5: round(r.volMa5), vol_ma20: round(r.volMa20),
    };
  });
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await db.from('indicators_daily').upsert(rows.slice(i, i + 500));
    if (error) throw new Error(`寫入 ${code} 指標失敗: ${error.message}`);
  }

  // 最新一日的訊號 = 技術面訊號 + K 線型態訊號
  const last = bars[bars.length - 1]!;
  const chipRows = (await loadChips(code, 60)).filter((r) => r.date <= last.date);
  const closeByDate = new Map(bars.map((b) => [b.date, b.close]));
  const chipSigs = chipSignals(chipRows, closeByDate);

  // 基本面:月營收與本益比訊號,以及本益比河流圖的模型目標價
  const { series, revenue } = await loadFundamentalInputs(code, closeByDate);
  const fundSigs = fundamentalSignals(revenue, series);
  const tp = computeTargetPrice(series);
  const lastVal = series[series.length - 1];
  if (lastVal) {
    const { error: tpErr } = await db.from('target_price').upsert({
      code, date: lastVal.date, eps_ttm: tp.epsTtm, low: tp.low, mid: tp.mid, high: tp.high, status: tp.status,
    });
    if (tpErr) throw new Error(`寫入 ${code} 目標價失敗: ${tpErr.message}`);
  }

  const signals = [...technicalSignals(bars, ind), ...latestPatternSignals(bars), ...chartPatternSignals(bars), ...chipSigs, ...fundSigs];
  const { error } = await db.from('signals_daily').upsert({ code, date: last.date, signals });
  if (error) throw new Error(`寫入 ${code} 訊號失敗: ${error.message}`);
  return { bars: bars.length, signals: signals.length };
}

export async function upsertBars(code: string, bars: Bar[]) {
  for (let i = 0; i < bars.length; i += 500) {
    const chunk = bars.slice(i, i + 500).map((b) => ({ code, ...b }));
    const { error } = await db.from('daily_bars').upsert(chunk);
    if (error) throw new Error(`寫入 ${code} 日 K 失敗: ${error.message}`);
  }
}
