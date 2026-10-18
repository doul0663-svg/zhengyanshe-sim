import { kdBlunt, type Bar, type IndicatorRow } from './indicators';
import type { Direction } from './signals';

/**
 * 各指標「目前狀態」的偏多/偏空判讀(以最新一根 K 線為準)。
 * 與 signals.ts 的差別:signals 只在「剛發生穿越或極端值」那一天出現,
 * 這裡每個指標每天都會給出方向,讓使用者一眼看出各指標目前站在哪一邊。
 * 判讀全部由程式規則決定,文案只描述狀態,不使用買賣指令用語。
 */
export interface IndicatorStatus {
  key: 'ma' | 'macd' | 'kd' | 'rsi' | 'bb' | 'volume';
  name: string;
  direction: Direction;
  /** 目前數值的簡述,例:「收盤 2420.00,位於 MA20 之下」 */
  reading: string;
  /** 這樣判斷的原因 */
  explanation: string;
  limitation: string;
}

export interface StatusSummary {
  bull: number;
  bear: number;
  neutral: number;
  /** 綜合傾向:多方多出至少 2 項為偏多、空方多出至少 2 項為偏空、其餘為分歧 */
  overall: '偏多' | '偏空' | '訊號分歧';
}

const f = (n: number, d = 2) => n.toFixed(d);

export function indicatorStatuses(bars: Bar[], ind: IndicatorRow[]): IndicatorStatus[] {
  const i = bars.length - 1;
  if (i < 1) return [];
  const bar = bars[i]!;
  const prevBar = bars[i - 1]!;
  const r = ind[i]!;
  const prev = ind[i - 1]!;
  const out: IndicatorStatus[] = [];

  // 均線
  if (r.ma5 !== null && r.ma10 !== null && r.ma20 !== null && r.ma60 !== null) {
    const above = [r.ma5, r.ma10, r.ma20, r.ma60].filter((m) => bar.close > m).length;
    const bull = r.ma5 > r.ma10 && r.ma10 > r.ma20 && r.ma20 > r.ma60;
    const bear = r.ma5 < r.ma10 && r.ma10 < r.ma20 && r.ma20 < r.ma60;
    let direction: Direction = '中性';
    let why = '收盤價與各條均線的相對位置不一致,多空方向不明確。';
    if (bull || above === 4 || (above >= 3 && r.ma20 > r.ma60)) {
      direction = '偏多';
      why = bull ? '均線呈多頭排列,且收盤價站在均線之上。' : above === 4 ? '收盤價站上全部 4 條均線,短中長期成本都在價格之下。' : '收盤價站上多數均線,且中期均線高於長期均線。';
    } else if (bear || above === 0 || (above <= 1 && r.ma20 < r.ma60)) {
      direction = '偏空';
      why = bear ? '均線呈空頭排列,且收盤價在均線之下。' : above === 0 ? '收盤價跌破全部 4 條均線,短中長期成本都在價格之上,形成上方壓力。' : '收盤價落在多數均線之下,且中期均線低於長期均線。';
    }
    out.push({
      key: 'ma',
      name: '均線',
      direction,
      reading: `收盤 ${f(bar.close)}:站上 ${above} / 4 條均線(MA5 ${f(r.ma5)}、MA20 ${f(r.ma20)}、MA60 ${f(r.ma60)})`,
      explanation: why,
      limitation: '均線是落後指標,轉折出現時價格已經走了一段;盤整時價格常在均線上下反覆。',
    });
  }

  // MACD
  if (r.dif !== null && r.dea !== null && r.macdHist !== null) {
    let direction: Direction = '中性';
    let why = 'DIF 與 DEA 幾乎重疊,動能沒有明確方向。';
    if (r.dif > r.dea) {
      direction = '偏多';
      why = r.dif > 0 ? 'DIF 在 DEA 之上且位於 0 軸上方,動能偏多且趨勢向上。' : 'DIF 在 DEA 之上但仍在 0 軸下方,屬於弱勢中的反彈動能。';
    } else if (r.dif < r.dea) {
      direction = '偏空';
      why = r.dif < 0 ? 'DIF 在 DEA 之下且位於 0 軸下方,動能偏空且趨勢向下。' : 'DIF 在 DEA 之下但仍在 0 軸上方,屬於強勢中的動能減弱。';
    }
    const trend = prev.macdHist !== null ? (r.macdHist > prev.macdHist ? '柱狀體擴大中' : '柱狀體縮小中') : '';
    out.push({
      key: 'macd',
      name: 'MACD',
      direction,
      reading: `DIF ${f(r.dif)}、DEA ${f(r.dea)}、柱狀 ${f(r.macdHist)}${trend ? `(${trend})` : ''}`,
      explanation: why,
      limitation: 'MACD 反應偏慢,盤整行情中 DIF 與 DEA 會頻繁交叉,方向容易反覆。',
    });
  }

  // KD
  if (r.k !== null && r.d !== null) {
    const blunt = kdBlunt(ind.slice(-60).map((x) => x.k));
    let direction: Direction = r.k > r.d ? '偏多' : r.k < r.d ? '偏空' : '中性';
    let why = r.k > r.d ? 'K 值在 D 值之上,短期買盤力道較強。' : r.k < r.d ? 'K 值在 D 值之下,短期買盤力道較弱。' : 'K 與 D 相同,方向不明。';
    if (r.k > 80) why += '目前在 80 以上的超買區,短線可能過熱,上方追價風險較高。';
    if (r.k < 20) why += '目前在 20 以下的超賣區,短線可能超跌,但下跌趨勢中可以持續鈍化。';
    if (direction === '偏多' && r.k > 80) direction = '中性';
    if (direction === '偏空' && r.k < 20) direction = '中性';
    out.push({
      key: 'kd',
      name: 'KD',
      direction,
      reading: `K ${f(r.k, 1)}、D ${f(r.d, 1)}${blunt.state ? `(${blunt.state} ${blunt.days} 日)` : r.k > 80 ? '(超買區)' : r.k < 20 ? '(超賣區)' : ''}`,
      explanation: blunt.state
        ? `K 值已連續 ${blunt.days} 日停在 ${blunt.state === '高檔鈍化' ? '80 以上' : '20 以下'}(${blunt.state})。${blunt.state === '高檔鈍化' ? '強勢上漲時 K 值會黏在高檔,此時「超買」不代表一定反轉' : '弱勢下跌時 K 值會黏在低檔,此時「超賣」不代表一定反彈'},KD 暫時失去判斷${blunt.state === '高檔鈍化' ? '高點' : '低點'}的功能,因此標為中性,請改看趨勢與其他指標。`
        : direction === '中性' && r.k !== r.d && (r.k > 80 || r.k < 20)
          ? `${why}極端區的方向判斷可靠度較低,因此標為中性。`
          : why,
      limitation: '強勢股的 KD 會長時間鈍化在高檔,弱勢股會鈍化在低檔;趨勢明顯時 KD 容易失準。',
    });
  }

  // RSI
  if (r.rsi14 !== null) {
    let direction: Direction = '中性';
    let why = '';
    if (r.rsi14 > 70) why = 'RSI 高於 70,上漲力道強但短線可能過熱,超買區不單獨視為方向訊號。';
    else if (r.rsi14 < 30) why = 'RSI 低於 30,下跌力道強但短線可能超跌,超賣區不單獨視為方向訊號。';
    else if (r.rsi14 >= 50) {
      direction = '偏多';
      why = 'RSI 在 50 以上、70 以下,近期上漲力道大於下跌力道,且尚未過熱。';
    } else {
      direction = '偏空';
      why = 'RSI 在 50 以下、30 以上,近期下跌力道大於上漲力道,且尚未超跌。';
    }
    out.push({
      key: 'rsi',
      name: 'RSI(14)',
      direction,
      reading: `RSI ${f(r.rsi14, 1)}`,
      explanation: why,
      limitation: '強勢趨勢中 RSI 可長時間停在 70 以上,弱勢趨勢中可長時間停在 30 以下,不代表一定反轉。',
    });
  }

  // 布林通道
  if (r.bbUpper !== null && r.bbMid !== null && r.bbLower !== null) {
    let direction: Direction = '中性';
    let why = '收盤價剛好在中軌上,多空均衡。';
    let pos = '位於中軌附近';
    if (bar.close > r.bbUpper) {
      direction = '偏多';
      pos = '突破上軌';
      why = '收盤價高於上軌,價格相對近期波動明顯偏強,但也可能短線過熱。';
    } else if (bar.close > r.bbMid) {
      direction = '偏多';
      pos = '在中軌與上軌之間';
      why = '收盤價在中軌(20 日均線)之上,價格運行在通道的偏強半邊。';
    } else if (bar.close < r.bbLower) {
      direction = '偏空';
      pos = '跌破下軌';
      why = '收盤價低於下軌,價格相對近期波動明顯偏弱,但也可能短線超賣。';
    } else if (bar.close < r.bbMid) {
      direction = '偏空';
      pos = '在中軌與下軌之間';
      why = '收盤價在中軌(20 日均線)之下,價格運行在通道的偏弱半邊。';
    }
    out.push({
      key: 'bb',
      name: '布林通道',
      direction,
      reading: `收盤 ${f(bar.close)}:${pos}(上 ${f(r.bbUpper)}、中 ${f(r.bbMid)}、下 ${f(r.bbLower)})`,
      explanation: why,
      limitation: '通道只反映價格相對近期波動的位置;通道很窄時代表即將變盤,但不告訴你方向。',
    });
  }

  // 量價
  if (prev.volMa5 !== null) {
    const heavy = bar.volume > prev.volMa5;
    const up = bar.close > prevBar.close;
    const down = bar.close < prevBar.close;
    let direction: Direction = '中性';
    let why = '價格沒有明顯漲跌,量價沒有給出方向。';
    if (up && heavy) {
      direction = '偏多';
      why = '今日上漲且成交量高於前 5 日均量,有買盤配合,價格上漲較有支撐。';
    } else if (down && heavy) {
      direction = '偏空';
      why = '今日下跌且成交量高於前 5 日均量,賣壓放大,價格下跌較有力道。';
    } else if (up) {
      why = '今日上漲但成交量低於前 5 日均量,量能沒有跟上,上漲的持續性存疑,因此標為中性。';
    } else if (down) {
      why = '今日下跌但成交量低於前 5 日均量,賣壓不大,因此標為中性。';
    }
    out.push({
      key: 'volume',
      name: '量價',
      direction,
      reading: `成交 ${bar.volume.toLocaleString('zh-TW')} 張,前 5 日均量 ${Math.round(prev.volMa5).toLocaleString('zh-TW')} 張;${up ? '收漲' : down ? '收跌' : '平盤'}`,
      explanation: why,
      limitation: '單日量價容易受事件影響(如指數調整、除權息);需看連續幾日的變化與股價所處的位置。',
    });
  }

  return out;
}

export function summarizeStatuses(list: IndicatorStatus[]): StatusSummary {
  const bull = list.filter((s) => s.direction === '偏多').length;
  const bear = list.filter((s) => s.direction === '偏空').length;
  const neutral = list.length - bull - bear;
  const overall = bull - bear >= 2 ? '偏多' : bear - bull >= 2 ? '偏空' : '訊號分歧';
  return { bull, bear, neutral, overall };
}
