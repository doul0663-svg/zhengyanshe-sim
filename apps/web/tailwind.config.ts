import type { Config } from 'tailwindcss';

/**
 * 設計系統(2026 11/12 起,規格見 .claude/agent-memory/proposals/006-design-system.md):
 * 顏色全部是 CSS 變數(定義在 globals.css 的 :root 與 [data-theme='dark']),所以淺色與深夜模式共用同一組名稱;
 * 寫成 rgb(var(--x) / <alpha-value>) 讓 bg-brand/20 這類透明度寫法照常能用。
 */
const c = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // 文字:ink 主、soft 次、mute 輔助(對底色 ≥4.5:1)、faint 只用於停用或占位
        ink: { DEFAULT: c('ink'), soft: c('ink-soft'), mute: c('ink-mute'), faint: c('ink-faint') },
        // 背景層次:paper(頁面底)→ surface(卡片)→ sunken(卡內嵌入區)
        paper: { DEFAULT: c('paper'), deep: c('paper-deep') },
        surface: c('surface'),
        sunken: c('sunken'),
        line: { DEFAULT: c('line'), strong: c('line-strong'), soft: c('line-soft') },
        // 市場語意色(固定,不拿來裝飾):台股紅漲綠跌;-soft 是淡底,-ink 是小字用的深色
        up: { DEFAULT: c('up'), soft: c('up-soft'), ink: c('up-ink') },
        down: { DEFAULT: c('down'), soft: c('down-soft'), ink: c('down-ink') },
        flat: c('flat'),
        brand: { DEFAULT: c('brand'), dark: c('brand-dark'), soft: c('brand-soft'), deep: c('brand-deep') },
        // 狀態色(和漲跌分開,避免「紅=錯誤=上漲」混淆)
        warn: { DEFAULT: c('warn'), soft: c('warn-soft'), line: c('warn-line') },
        danger: { DEFAULT: c('danger'), soft: c('danger-soft') },
        stamp: c('danger'),
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        serif: ['var(--font-serif)', 'serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
      },
      // 字級(rem;html 已是 113% 縮放):display 報價大數字、h1～h3 標題、body 內文、body-sm 說明、caption 註記(下限 12px)
      fontSize: {
        display: ['2.25rem', { lineHeight: '1.1', fontWeight: '600' }],
        h1: ['1.75rem', { lineHeight: '1.25', fontWeight: '700' }],
        h2: ['1.25rem', { lineHeight: '1.35', fontWeight: '700' }],
        h3: ['1rem', { lineHeight: '1.4', fontWeight: '600' }],
        body: ['0.9375rem', { lineHeight: '1.7' }],
        'body-sm': ['0.8125rem', { lineHeight: '1.6' }],
        caption: ['0.75rem', { lineHeight: '1.5' }],
        'num-lg': ['1.5rem', { lineHeight: '1.2', fontWeight: '500' }],
      },
      boxShadow: {
        card: '0 1px 2px rgb(var(--shadow) / 0.05), 0 1px 1px rgb(var(--shadow) / 0.03)',
        raised: '0 4px 12px rgb(var(--shadow) / 0.08)',
        pop: '0 12px 32px rgb(var(--shadow) / 0.16)',
      },
      keyframes: {
        shimmer: { '0%': { backgroundPosition: '100% 0' }, '100%': { backgroundPosition: '-100% 0' } },
        'fade-up': { '0%': { opacity: '0', transform: 'translateY(8px)' }, '100%': { opacity: '1', transform: 'none' } },
      },
      animation: {
        shimmer: 'shimmer 1.4s linear infinite',
        // 只用 backwards:播完後不留 transform,否則 main 會變成 fixed 元素的定位基準,全螢幕圖表會被困在頁面裡(2026-12-10)
        'fade-up': 'fade-up 0.32s cubic-bezier(0.2, 0.8, 0.2, 1) backwards',
      },
    },
  },
  plugins: [],
} satisfies Config;
