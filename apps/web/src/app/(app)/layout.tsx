'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useTheme } from '@/lib/theme';
import { Header } from '@/components/Header';
import { supabase } from '@/lib/supabase/client';
import { loadClosedDates } from '@/lib/tradingCalendar';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const theme = useTheme();
  const [name, setName] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  // 先載入休市日(約 0.1 秒),頁面才能正確判斷「資料是不是過期」;最多等 2 秒
  const [calReady, setCalReady] = useState(false);

  useEffect(() => {
    void Promise.race([loadClosedDates(), new Promise((r) => setTimeout(r, 2000))]).finally(() => setCalReady(true));
  }, []);

  useEffect(() => {
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return;
      const { data } = await supabase.from('profiles').select('display_name, role').eq('id', auth.user.id).single();
      setName(data?.display_name ?? '');
      setIsAdmin(data?.role === 'admin');
    })();
  }, []);

  // 使用情況紀錄：每天第一次打開網站時記一筆「今天有來」（管理員只看得到整體人數）。
  // 同一台裝置一天只呼叫一次；分頁開著過夜、隔天切回來時也會補記。
  useEffect(() => {
    const touch = () => {
      if (document.visibilityState !== 'visible') return;
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(new Date());
      try {
        if (localStorage.getItem('zys-active-day') === today) return;
      } catch {
        /* 讀不到就照樣記，資料庫本身不會重複 */
      }
      void supabase.rpc('touch_active').then(({ error }) => {
        if (error) return;
        try {
          localStorage.setItem('zys-active-day', today);
        } catch {
          /* 存不了下次再記一次也沒關係 */
        }
      });
    };
    touch();
    document.addEventListener('visibilitychange', touch);
    return () => document.removeEventListener('visibilitychange', touch);
  }, []);

  return (
    // 手機底部有固定分頁列(約 56px),所以整頁底部要留空間,頁尾才不會被蓋住
    <div className="flex min-h-screen flex-col pb-[calc(3.5rem+env(safe-area-inset-bottom))] lg:pb-0">
      {/* 鍵盤使用者:第一個 Tab 會出現「跳到主要內容」 */}
      <a href="#main" className="sr-only z-50 rounded-md bg-brand px-3 py-2 text-sm text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        跳到主要內容
      </a>
      <Header displayName={name} isAdmin={isAdmin} />
      {/* key=路徑:換頁時內容輕輕淡入(320ms;系統設定減少動態效果時由全域規則關閉) */}
      <main id="main" key={`${pathname}|${theme}`} className="mx-auto w-full max-w-6xl flex-1 animate-fade-up px-4 py-6">
        {calReady ? children : <div className="card h-64 skeleton" />}
      </main>
      <footer className="border-t border-line bg-surface px-4 py-3 text-center text-caption leading-5 text-ink-mute">
        本平台為社團教學用看盤工具，所有分析與目標價均為程式依公開資料計算（AI 分析為解讀），不構成任何投資建議。
      </footer>
    </div>
  );
}
