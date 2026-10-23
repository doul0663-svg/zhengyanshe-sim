'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchAllRows } from '@/lib/fetchAll';
import { supabase } from '@/lib/supabase/client';
import { APP_NAME } from '@/lib/brand';
import { InstallButton } from './InstallButton';
import { TextSizeControl } from './TextSizeControl';

interface StockLite {
  code: string;
  name: string;
}

const NAV = [
  { href: '/', label: '首頁' },
  { href: '/calendar', label: '行事曆' },
  { href: '/macro', label: '總體經濟' },
  { href: '/help', label: '說明' },
];

export function Header({ displayName, isAdmin = false }: { displayName: string; isAdmin?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const [stocks, setStocks] = useState<StockLite[]>([]);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchAllRows<StockLite>((from, to) => supabase.from('stocks').select('code, name').eq('is_active', true).order('code').range(from, to))
      .then((rows) => setStocks(rows))
      .catch(() => setStocks([]));
  }, []);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    return stocks.filter((s) => s.code.startsWith(t) || s.name.toLowerCase().includes(t)).slice(0, 8);
  }, [q, stocks]);

  function go(code: string) {
    setQ('');
    setOpen(false);
    router.push(`/stock/${code}`);
  }

  async function logout() {
    await supabase.auth.signOut();
    router.replace('/login');
  }

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2.5">
        <Link href="/" className="order-1 font-serif text-lg font-bold text-brand">
          {APP_NAME}
        </Link>

        <nav className="order-3 flex w-full gap-1 overflow-x-auto text-sm md:order-2 md:w-auto">
          {[...NAV, ...(isAdmin ? [{ href: '/admin/status', label: '系統狀態' }] : [])].map((n) => {
            const active = n.href === '/' ? pathname === '/' : pathname.startsWith(n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                className={`shrink-0 rounded-md px-3 py-1.5 ${active ? 'bg-paper font-medium text-ink' : 'text-ink-soft hover:text-ink'}`}
              >
                {n.label}
              </Link>
            );
          })}
        </nav>

        <div ref={boxRef} className="relative order-4 w-full md:order-3 md:ml-auto md:w-72">
          <input
            className="input"
            placeholder="搜尋股票代號或名稱"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && results[0]) go(results[0].code);
              if (e.key === 'Escape') setOpen(false);
            }}
            aria-label="搜尋股票"
          />
          {open && q.trim() && (
            <ul className="card absolute left-0 right-0 top-full z-30 mt-1 max-h-72 overflow-auto shadow-lg">
              {results.length === 0 ? (
                <li className="px-3 py-2 text-sm text-ink-faint">找不到符合的股票(僅限社團開放的股票清單)</li>
              ) : (
                results.map((s) => (
                  <li key={s.code}>
                    <button onClick={() => go(s.code)} className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-paper">
                      <span className="num w-12 text-ink-soft">{s.code}</span>
                      <span>{s.name}</span>
                    </button>
                  </li>
                ))
              )}
            </ul>
          )}
        </div>

        <div className="order-2 ml-auto flex items-center gap-3 text-sm md:order-4 md:ml-0">
          <InstallButton />
          <TextSizeControl />
          <span className="hidden text-ink-soft sm:inline">{displayName}</span>
          <button onClick={logout} className="text-ink-faint hover:text-ink">
            登出
          </button>
        </div>
      </div>
    </header>
  );
}
