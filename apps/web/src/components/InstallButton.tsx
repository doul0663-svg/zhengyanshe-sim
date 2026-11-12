'use client';

import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * 「安裝 APP(安卓版)」按鈕:只在安卓手機的瀏覽器裡顯示。已經安裝、從主畫面圖示開啟(獨立視窗模式)時整個隱藏,
 * 所以安裝後的 APP 裡不會再出現「安裝」的字樣。
 * 瀏覽器允許安裝時會直接跳出安裝視窗;還沒允許時(例如剛打開網站)顯示手動安裝的步驟。
 */
export function InstallButton({ className = '' }: { className?: string }) {
  const [evt, setEvt] = useState<BeforeInstallPromptEvent | null>(null);
  const [hide, setHide] = useState(true); // 先隱藏,確認是安卓瀏覽器分頁後才顯示
  const [help, setHelp] = useState(false);
  // 三星瀏覽器安裝的 APP 常被手機的 Google Play 安全防護擋下(顯示「已封鎖不安全的應用程式」),要改用 Chrome
  const [samsung, setSamsung] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    // 平板的 Chrome 常開「電腦版網站」,UA 不含 Android,所以也認「Linux + 觸控」
    setHide(standalone || !(/Android/i.test(navigator.userAgent) || (/Linux/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)));
    setSamsung(/SamsungBrowser/i.test(navigator.userAgent));
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setHide(true);
      setEvt(null);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (hide) return null;
  return (
    <span className={`relative inline-block ${className}`}>
      <button
        onClick={async () => {
          if (evt && !samsung) {
            await evt.prompt();
            setEvt(null);
          } else {
            setHelp((v) => !v);
          }
        }}
        className="rounded-md border border-brand bg-surface px-3 py-1.5 text-sm font-medium text-brand hover:bg-paper"
      >
        {samsung ? '安裝 APP（請改用 Chrome）' : '安裝 APP（安卓版）'}
      </button>
      {help && (
        <span role="dialog" className="absolute right-0 top-full z-30 mt-2 block w-64 rounded-md border border-line bg-surface p-3 text-left text-xs leading-relaxed text-ink-soft shadow-lg">
          {samsung
            ? '三星瀏覽器安裝的 APP 容易被手機的 Google Play 安全防護擋下（會顯示「已封鎖不安全的應用程式」）。請改用 Chrome 開啟本站，再點右上角「⋮」選「安裝應用程式」。不想安裝的話，直接在瀏覽器裡使用網頁也一樣。'
            : '目前瀏覽器沒有提供一鍵安裝（通常是已經安裝過，或剛打開網站）。如果桌面已有圖示，直接點圖示開啟即可。要安裝請點瀏覽器右上角的「⋮」選單，選「安裝應用程式」（或「加到主畫面」），再按「安裝」。完成後桌面會出現圖示，之後直接點圖示就能開啟，不用再開瀏覽器。'}
          <button onClick={() => setHelp(false)} className="mt-2 block text-brand">
            知道了
          </button>
        </span>
      )}
    </span>
  );
}

/** 註冊最小的 service worker(讓瀏覽器認得這是可安裝的應用程式,不快取任何資料) */
export function PwaRegister() {
  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);
  return null;
}
