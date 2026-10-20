'use client';

import { useEffect, useState } from 'react';
import { Header } from '@/components/Header';
import { supabase } from '@/lib/supabase/client';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const [name, setName] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return;
      const { data } = await supabase.from('profiles').select('display_name, role').eq('id', auth.user.id).single();
      setName(data?.display_name ?? '');
      setIsAdmin(data?.role === 'admin');
    })();
  }, []);

  return (
    <div className="flex min-h-screen flex-col">
      <Header displayName={name} isAdmin={isAdmin} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
      <footer className="border-t border-line bg-white px-4 py-3 text-center text-xs text-ink-faint">
        本平台為社團教學用看盤工具,所有分析與目標價均為程式依公開資料計算(AI 分析為解讀),不構成任何投資建議。
      </footer>
    </div>
  );
}
