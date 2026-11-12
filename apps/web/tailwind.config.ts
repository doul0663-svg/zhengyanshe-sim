import type { Config } from 'tailwindcss';

/**
 * 設計系統(2026 11/12 起逐步導入,規格見 .claude/agent-memory/proposals/006-design-system.md):
 * 只「新增」token,舊的 ink／paper／line／brand／up／down 全部保留,所以既有畫面不會壞,之後逐步改用新名稱。
 */
export default {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // 文字:ink 主、soft 次、mute 輔助(對白底 5.4:1,達 WCAG AA)、faint 只用於停用或占位
        ink: { DEFAULT: '#0f1b2d', soft: '#4a5568', mute: '#5f6b7d', faint: '#8794a6' },
        // 背景層次:canvas(頁面底)→ surface(卡片)→ sunken(卡內嵌入區)
        paper: { DEFAULT: '#eef1f5', deep: '#e1e6ed' },
        surface: '#ffffff',
        sunken: '#f5f7fa',
        line: { DEFAULT: '#d3dae4', strong: '#b9c3d1', soft: '#e6ebf2' },
        // 市場語意色(固定,不拿來裝飾):台股紅漲綠跌;-soft 是淡底,-ink 是小字用的深色
        up: { DEFAULT: '#d63a3a', soft: '#fdecec', ink: '#a92727' },
        down: { DEFAULT: '#168a5c', soft: '#e6f5ee', ink: '#0f6a45' },
        flat: '#5f6b7d',
        brand: { DEFAULT: '#1d4e89', dark: '#143a68', soft: '#e8eff8', deep: '#0a1628' },
        // 狀態色(和漲跌分開,避免「紅=錯誤=上漲」混淆)
        warn: { DEFAULT: '#b45309', soft: '#fff7e6', line: '#f1d9a3' },
        danger: { DEFAULT: '#b8412f', soft: '#fdf0ed' },
        stamp: '#b8412f',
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
        card: '0 1px 2px rgba(15,27,45,0.05), 0 1px 1px rgba(15,27,45,0.03)',
        raised: '0 4px 12px rgba(15,27,45,0.08)',
        pop: '0 12px 32px rgba(15,27,45,0.16)',
      },
      keyframes: {
        shimmer: { '0%': { backgroundPosition: '100% 0' }, '100%': { backgroundPosition: '-100% 0' } },
        'fade-up': { '0%': { opacity: '0', transform: 'translateY(8px)' }, '100%': { opacity: '1', transform: 'none' } },
      },
      animation: {
        shimmer: 'shimmer 1.4s linear infinite',
        'fade-up': 'fade-up 0.32s cubic-bezier(0.2, 0.8, 0.2, 1) both',
      },
    },
  },
  plugins: [],
} satisfies Config;
