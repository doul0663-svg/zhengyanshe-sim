import type { Config } from 'tailwindcss';

export default {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: '#0f1b2d', soft: '#4a5568', faint: '#8794a6' },
        paper: { DEFAULT: '#eef1f5', deep: '#e1e6ed' },
        line: '#d3dae4',
        up: '#d63a3a', // 台股:紅漲
        down: '#168a5c', // 台股:綠跌
        brand: { DEFAULT: '#1d4e89', dark: '#143a68' },
        stamp: '#b8412f',
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        serif: ['var(--font-serif)', 'serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
} satisfies Config;
