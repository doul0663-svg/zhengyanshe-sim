/** 品牌圖形:七根 K 線加一條均線(開場動畫與登入頁共用)。animate=true 時由 globals.css 的 .zys-c／.zys-line 做長出與畫線動畫。 */
export const CANDLES: { body: [number, number]; wick: [number, number]; up: boolean }[] = [
  { body: [70, 18], wick: [62, 96], up: false },
  { body: [58, 24], wick: [50, 90], up: true },
  { body: [48, 22], wick: [40, 76], up: true },
  { body: [52, 16], wick: [42, 74], up: false },
  { body: [38, 26], wick: [28, 70], up: true },
  { body: [26, 24], wick: [18, 56], up: true },
  { body: [16, 20], wick: [8, 42], up: true },
];
const LINE = '35,82 65,70 95,62 125,58 155,46 185,36 215,24';

export function BrandMark({ animate = false, width = 240, className }: { animate?: boolean; width?: number; className?: string }) {
  return (
    <svg viewBox="0 0 240 110" width={width} height={(width * 110) / 240} className={className} aria-hidden="true">
      {CANDLES.map((c, i) => {
        const x = 35 + i * 30;
        const color = c.up ? '#e0474c' : '#2aa876';
        return (
          <g key={i} className={animate ? 'zys-c' : undefined} style={animate ? { animationDelay: `${i * 0.08}s` } : undefined}>
            <line x1={x} x2={x} y1={c.wick[0]} y2={c.wick[1]} stroke={color} strokeWidth="2" />
            <rect x={x - 8} y={c.body[0]} width="16" height={c.body[1]} rx="2" fill={color} />
          </g>
        );
      })}
      <polyline className={animate ? 'zys-line' : undefined} points={LINE} fill="none" stroke="#ffffff" strokeOpacity="0.9" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
