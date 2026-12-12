'use client';

import dynamic from 'next/dynamic';
import { useMemo, useState } from 'react';
import { regressionChannel, supportResistance, zigzag } from '@zys/shared';
import { fmtPct, fmtPrice, fmtYmd, trendColor } from '@/lib/format';
import type { ChartData } from '@/lib/useChartData';

const TrendChart = dynamic(() => import('./TrendChart').then((m) => m.TrendChart), {
  ssr: false,
  loading: () => <div className="card h-96 skeleton" />,
});

const SENSITIVITY = [
  { label: '敏感 3%', value: 0.03 },
  { label: '標準 5%', value: 0.05 },
  { label: '粗略 8%', value: 0.08 },
];
const WINDOWS = [30, 60, 120];

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className={`rounded-full border px-3 py-1 text-xs ${on ? 'border-brand bg-brand-soft text-ink' : 'border-line bg-surface text-ink-mute hover:bg-paper'}`}
    >
      {children}
    </button>
  );
}

/** 轉折點、支撐壓力、趨勢通道分頁。參數可調,全部由程式依標準算法計算。 */
export function TrendTab({ data }: { data: ChartData }) {
  const [threshold, setThreshold] = useState(0.05);
  const [windowN, setWindowN] = useState(60);
  const [showZigzag, setShowZigzag] = useState(true);
  const [showLevels, setShowLevels] = useState(true);
  const [showChannel, setShowChannel] = useState(true);

  const bars = data.bars;
  const last = bars[bars.length - 1]!;
  const pivots = useMemo(() => zigzag(bars, threshold), [bars, threshold]);
  const levels = useMemo(() => supportResistance(pivots, last.close), [pivots, last.close]);
  const channel = useMemo(() => regressionChannel(bars, windowN), [bars, windowN]);

  const pos = channel?.position ?? null;
  const posText =
    pos === null ? '—' : pos > 1 ? '高於上軌' : pos < 0 ? '低於下軌' : `位於通道的 ${Math.round(pos * 100)}%(0% 為下軌、100% 為上軌)`;
  const trendText =
    channel === null
      ? ''
      : channel.r2 < 0.3
        ? '價格與直線的吻合度低，趨勢不明顯'
        : channel.slope > 0
          ? '迴歸線向上'
          : '迴歸線向下';

  return (
    <div className="space-y-3">
      {/* 設定區壓縮、說明移到圖下方:電腦一個畫面就看得到圖 */}
      <section className="card space-y-2 px-4 py-3">
        <h2 className="text-h3">轉折點、支撐壓力與趨勢通道</h2>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="label mr-1">轉折敏感度</span>
            {SENSITIVITY.map((s) => (
              <Chip key={s.value} on={threshold === s.value} onClick={() => setThreshold(s.value)}>
                {s.label}
              </Chip>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="label mr-1">通道天數</span>
            {WINDOWS.map((w) => (
              <Chip key={w} on={windowN === w} onClick={() => setWindowN(w)}>
                {w} 日
              </Chip>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="label mr-1">顯示</span>
            <Chip on={showZigzag} onClick={() => setShowZigzag(!showZigzag)}>轉折線</Chip>
            <Chip on={showLevels} onClick={() => setShowLevels(!showLevels)}>支撐壓力</Chip>
            <Chip on={showChannel} onClick={() => setShowChannel(!showChannel)}>迴歸通道</Chip>
          </div>
        </div>
      </section>

      <TrendChart bars={bars} pivots={pivots} levels={levels} channel={channel} showZigzag={showZigzag} showLevels={showLevels} showChannel={showChannel} />
      <p className="text-xs text-ink-mute">
        敏感度是「價格從上一個極值反向走多少才算一個轉折」：數字越小，轉折越多、越細；數字越大，只留下大波段。沒有哪個設定是唯一正確的，多切換看看差異。
      </p>

      <div className="grid gap-5 md:grid-cols-2">
        <section className="card space-y-2 p-5">
          <h3 className="font-bold">趨勢通道（近 {Math.min(windowN, bars.length)} 日）</h3>
          {channel ? (
            <dl className="grid grid-cols-[7rem_1fr] gap-y-1.5 text-sm">
              <dt className="label">每日斜率</dt>
              <dd className={`num ${trendColor(channel.slope)}`}>{channel.slopePctPerDay > 0 ? '+' : ''}{channel.slopePctPerDay.toFixed(3)}%({trendText})</dd>
              <dt className="label">吻合度 R²</dt>
              <dd className="num">{channel.r2.toFixed(2)}</dd>
              <dt className="label">通道寬度</dt>
              <dd className="num">±{fmtPrice(channel.k * channel.std)} 元</dd>
              <dt className="label">最新收盤位置</dt>
              <dd>{posText}</dd>
            </dl>
          ) : (
            <p className="text-sm text-ink-soft">資料不足，無法計算。</p>
          )}
          <p className="border-t border-line pt-2 text-xs leading-relaxed text-ink-mute">
            <span className="font-medium text-warn">限制：</span>
            通道是過去價格的統計描述，不是未來的邊界。價格不是直線，R² 低時通道的意義很小；不同的天數會得到很不同的通道。價格跌出下軌或衝出上軌，不代表一定反轉或延續。
          </p>
        </section>

        <section className="card space-y-2 p-5">
          <h3 className="font-bold">支撐與壓力價位</h3>
          {levels.length === 0 ? (
            <p className="text-sm text-ink-soft">在這個敏感度下，沒有價位被轉折點碰過 2 次以上。可以把敏感度調高（數字調小）再看。</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-xs text-ink-mute">
                  <th className="py-1.5 text-left font-normal">類型</th>
                  <th className="text-right font-normal">價位</th>
                  <th className="text-right font-normal">距最新收盤</th>
                  <th className="text-right font-normal">碰觸次數</th>
                </tr>
              </thead>
              <tbody>
                {levels.map((l) => (
                  <tr key={`${l.kind}${l.price}`} className="border-b border-line/60">
                    <td className={`py-1.5 ${l.kind === '壓力' ? 'text-warn' : 'text-[#0e9aa7]'}`}>{l.kind}</td>
                    <td className="num text-right">{fmtPrice(l.price)}</td>
                    <td className={`num text-right ${trendColor(l.distancePct)}`}>{fmtPct(l.distancePct)}</td>
                    <td className="num text-right">{l.touches}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="border-t border-line pt-2 text-xs leading-relaxed text-ink-mute">
            <span className="font-medium text-warn">限制：</span>
            價位是把已確認的轉折高低點依價格相近（1.5% 內）歸納而來，是一個區間而不是精確的一點；價格突破後，原本的壓力有時會變成支撐，反之亦然。碰觸次數受選取的期間影響很大。
          </p>
        </section>
      </div>

      <section className="card space-y-2 p-5">
        <h3 className="font-bold">最近的轉折點</h3>
        {pivots.length === 0 ? (
          <p className="text-sm text-ink-soft">在這個敏感度下沒有走出任何轉折。</p>
        ) : (
          <ul className="flex flex-wrap gap-2 text-sm">
            {[...pivots].reverse().slice(0, 6).map((p) => (
              <li key={p.index} className="rounded-md border border-line px-3 py-1.5">
                <span className="num text-ink-soft">{fmtYmd(p.date)}</span>
                <span className={`ml-2 font-medium ${p.type === 'high' ? 'text-up' : 'text-down'}`}>{p.type === 'high' ? '高點' : '低點'}</span>
                <span className="num ml-2">{fmtPrice(p.price)}</span>
                {!p.confirmed && <span className="ml-2 text-xs text-warn">未確認</span>}
              </li>
            ))}
          </ul>
        )}
        <p className="border-t border-line pt-2 text-xs leading-relaxed text-ink-mute">
          <span className="font-medium text-warn">限制：</span>
          轉折點要等價格反向走超過門檻之後才能確認，所以只能事後看見，不能拿來即時預測；最後一個轉折「未確認」，會隨新價格改變位置。
        </p>
      </section>

      <p className="text-xs text-ink-mute">
        轉折點採 ZigZag 算法，趨勢通道採線性迴歸通道（最近 N 日收盤價的最小平方法直線，上下軌各 2 個標準差，多數看盤軟體的預設）。
        頸線、三角收斂這類需要判斷高低點組合的價格形態，目前還沒有做。以上只描述價格，不是買賣建議。
      </p>
    </div>
  );
}
