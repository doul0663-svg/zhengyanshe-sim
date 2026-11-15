import type { Metadata, Viewport } from 'next';
import { IBM_Plex_Mono, Noto_Sans_TC, Noto_Serif_TC } from 'next/font/google';
import { FullwidthPunct } from '@/components/FullwidthPunct';
import { IntroSplash } from '@/components/IntroSplash';
import { PwaRegister } from '@/components/InstallButton';
import { ZoomGuard } from '@/components/ZoomGuard';
import './globals.css';
import { APP_NAME, APP_TAGLINE } from '@/lib/brand';

const sans = Noto_Sans_TC({ subsets: ['latin'], weight: ['400', '500', '700'], variable: '--font-sans', display: 'swap', preload: false });
const serif = Noto_Serif_TC({ subsets: ['latin'], weight: ['600', '700'], variable: '--font-serif', display: 'swap', preload: false });
const mono = IBM_Plex_Mono({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-mono', display: 'swap' });

export const metadata: Metadata = {
  title: APP_NAME,
  description: APP_TAGLINE,
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icons/icon-192.png', apple: '/icons/apple-touch-icon.png' },
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: 'default' },
};

/** 手機瀏覽器禁止雙指縮放網頁(看不清楚字請用右上角的「文字大小」) */
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: '#0b182c',
};

/** 在畫面繪製前套用已儲存的文字大小,避免載入時字體跳動 */
const TEXT_SCALE_SCRIPT = "try{var s=Number(localStorage.getItem('zys-text-scale-v2'));if([0.875,1,1.125,1.25,1.5].indexOf(s)>=0)document.documentElement.style.setProperty('--text-scale',String(s))}catch(e){}";

/** 在畫面繪製前套用深夜模式,避免淺色閃一下(使用者選了「深夜」,或選了「跟隨系統」且系統是深色) */
const THEME_SCRIPT = "try{var m=localStorage.getItem('zys-theme');if(m==='dark'||(m==='auto'&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.dataset.theme='dark'}catch(e){}";

/** 開場動畫:同一個瀏覽分頁只播一次;系統設定「減少動態效果」的人不播放 */
const INTRO_SCRIPT = "try{if(sessionStorage.getItem('zys-intro')||matchMedia('(prefers-reduced-motion: reduce)').matches)document.documentElement.classList.add('no-intro');else sessionStorage.setItem('zys-intro','1')}catch(e){}";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-TW" suppressHydrationWarning className={`${sans.variable} ${serif.variable} ${mono.variable}`}>
      <body className="min-h-screen">
        <script dangerouslySetInnerHTML={{ __html: INTRO_SCRIPT }} />
        <IntroSplash />
        <PwaRegister />
        <script dangerouslySetInnerHTML={{ __html: TEXT_SCALE_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <ZoomGuard />
        <FullwidthPunct />
        {children}
      </body>
    </html>
  );
}
