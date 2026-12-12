'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchAllRows } from '@/lib/fetchAll';
import { supabase } from '@/lib/supabase/client';
import { APP_NAME } from '@/lib/brand';
import { InstallButton } from './InstallButton';
import { TextSizeControl } from './TextSizeControl';
import { ThemeButton, ThemeSegmented } from './ThemeToggle';
import { AdminHealthDot } from './AdminHealthDot';

interface StockLite {
  code: string;
  name: string;
}

/** 電腦版頁首導覽 */
const NAV = [
  { href: '/', label: '首頁' },
  { href: '/macro', label: '總體經濟' },
  { href: '/watchlist', label: '自選股' },
  { href: '/calendar', label: '行事曆' },
  { href: '/learn', label: '學習' },
  { href: '/help', label: '說明' },
  { href: '/feedback', label: '反應區' },
];

/** 手機底部分頁列的圖示(24×24 線條圖示) */
const ICONS = {
  home: <path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </>
  ),
  star: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.2 6.5 20.2l1-6.2L3 9.6l6.2-.9z" />,
  macro: <path d="M4 20V11M10 20V4M16 20v-7M22 20H2" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </>
  ),
  more: (
    <>
      <circle cx="5" cy="12" r="1.2" />
      <circle cx="12" cy="12" r="1.2" />
      <circle cx="19" cy="12" r="1.2" />
    </>
  ),
};
const Icon = ({ d }: { d: keyof typeof ICONS }) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {ICONS[d]}
  </svg>
);

const BOTTOM_TABS: { href: string; label: string; icon: keyof typeof ICONS }[] = [
  { href: '/', label: '首頁', icon: 'home' },
  { href: '/macro', label: '總經', icon: 'macro' },
  { href: '/watchlist', label: '自選股', icon: 'star' },
  { href: '/calendar', label: '行事曆', icon: 'calendar' },
];

export function Header({ displayName, isAdmin = false }: { displayName: string; isAdmin?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const [stocks, setStocks] = useState<StockLite[]>([]);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  /** 手機的滑出面板:搜尋或更多 */
  const [sheet, setSheet] = useState<'search' | 'more' | null>(null);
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

  // 換頁後收起面板;按 Esc 也收起
  useEffect(() => setSheet(null), [pathname]);
  useEffect(() => {
    if (!sheet) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setSheet(null);
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [sheet]);

  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    return stocks.filter((s) => s.code.startsWith(t) || s.name.toLowerCase().includes(t)).slice(0, 8);
  }, [q, stocks]);

  function go(code: string) {
    setQ('');
    setOpen(false);
    setSheet(null);
    router.push(`/stock/${code}`);
  }

  async function logout() {
    await supabase.auth.signOut();
    router.replace('/login');
  }

  const links = [...NAV, ...(isAdmin ? [{ href: '/admin/status', label: '系統狀態' }] : [])];
  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href));
  const searchList = (onPick: (code: string) => void) =>
    results.length === 0 ? (
      <li className="px-3 py-3 text-sm text-ink-mute">找不到符合的股票（僅限社團開放的股票清單）</li>
    ) : (
      results.map((s) => (
        <li key={s.code}>
          <button onClick={() => onPick(s.code)} className="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-paper">
            <span className="num w-14 text-ink-soft">{s.code}</span>
            <span>{s.name}</span>
          </button>
        </li>
      ))
    );

  return (
    <>
      <header className="hdr-dark z-20 border-b-[3px] border-double border-[#e3b25a] lg:sticky lg:top-0">
        <div className="mx-auto flex max-w-6xl items-center gap-x-3 gap-y-2 px-4 py-2 xl:gap-x-5 lg:py-1.5">
          <Link href="/" className="shrink-0 whitespace-nowrap font-serif text-lg font-bold tracking-wider text-white lg:order-1">
            {APP_NAME}
          </Link>

          {/* 電腦版:橫向導覽與搜尋框 */}
          <nav className="hidden gap-1 text-sm lg:order-2 lg:flex" aria-label="主要導覽">
            {links.map((n) => (
              <Link key={n.href} href={n.href} className={`shrink-0 whitespace-nowrap border-b-2 px-2 py-1.5 2xl:px-3 ${isActive(n.href) ? 'border-[#e3b25a] font-bold text-white' : 'border-transparent text-ink-soft hover:text-white'}`}>
                {n.label}
              </Link>
            ))}
          </nav>

          <div ref={boxRef} className="relative hidden w-32 shrink-0 lg:order-3 xl:w-52 2xl:w-64 lg:mx-auto lg:block">
            <input
              className="input !py-2"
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
            {open && q.trim() && <ul className="card absolute left-0 right-0 top-full z-30 mt-1 max-h-72 overflow-auto shadow-pop">{searchList(go)}</ul>}
          </div>

          <div className="ml-auto flex items-center gap-2 text-sm lg:order-4 lg:ml-0 lg:gap-2 lg:shrink-0">
            <InstallButton />
            {isAdmin && (
              <div className="hidden md:block">
                <AdminHealthDot />
              </div>
            )}
            <div className="hidden md:block">
              <ThemeButton />
            </div>
            <div className="hidden md:block">
              <TextSizeControl />
            </div>
            <span className="sr-only">{displayName}</span>
            <button onClick={logout} className="hidden text-ink-mute hover:text-ink md:inline">
              登出
            </button>
          </div>
        </div>
      </header>

      {/* 手機:底部固定分頁列(拇指就能點) */}
      <nav className="hdr-dark fixed inset-x-0 bottom-0 z-30 border-t-[3px] border-double border-[#e3b25a] lg:hidden" aria-label="主要導覽" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <ul className="mx-auto grid max-w-3xl grid-cols-6">
          {BOTTOM_TABS.map((t) => (
            <li key={t.href}>
              <Link href={t.href} aria-current={isActive(t.href) ? 'page' : undefined} className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-caption ${isActive(t.href) ? 'font-medium text-brand' : 'text-ink-mute'}`}>
                <Icon d={t.icon} />
                {t.label}
              </Link>
            </li>
          ))}
          <li>
            <button onClick={() => setSheet(sheet === 'search' ? null : 'search')} aria-expanded={sheet === 'search'} className={`flex min-h-14 w-full flex-col items-center justify-center gap-0.5 text-caption ${sheet === 'search' ? 'font-medium text-brand' : 'text-ink-mute'}`}>
              <Icon d="search" />
              搜尋
            </button>
          </li>
          <li>
            <button onClick={() => setSheet(sheet === 'more' ? null : 'more')} aria-expanded={sheet === 'more'} className={`flex min-h-14 w-full flex-col items-center justify-center gap-0.5 text-caption ${sheet === 'more' || ['/learn', '/help', '/feedback', '/admin'].some((p) => pathname.startsWith(p)) ? 'font-medium text-brand' : 'text-ink-mute'}`}>
              <Icon d="more" />
              更多
            </button>
          </li>
        </ul>
      </nav>

      {sheet && (
        <div className="fixed inset-0 z-[25] lg:hidden" role="dialog" aria-modal="true" aria-label={sheet === 'search' ? '搜尋股票' : '更多'}>
          <button className="absolute inset-0 bg-brand-deep/40" onClick={() => setSheet(null)} aria-label="關閉" />
          <div className="absolute inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] max-h-[70vh] overflow-y-auto rounded-t-xl bg-surface p-4 shadow-pop animate-fade-up">
            {sheet === 'search' ? (
              <>
                <input
                  autoFocus
                  className="input"
                  placeholder="搜尋股票代號或名稱"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && results[0] && go(results[0].code)}
                  aria-label="搜尋股票"
                />
                {q.trim() ? <ul className="mt-2 divide-y divide-line-soft">{searchList(go)}</ul> : <p className="mt-3 text-body-sm text-ink-mute">輸入股票代號或名稱，例如 2330 或 台積電。</p>}
              </>
            ) : (
              <>
                {displayName && <p className="mb-2 text-body-sm text-ink-mute">登入身分：{displayName}</p>}
                <div className="mb-1 flex items-center justify-between border-b border-line-soft pb-3">
                  <span className="text-body text-ink">文字大小</span>
                  <TextSizeControl />
                </div>
                <div className="mb-1 flex items-center justify-between border-b border-line-soft py-3">
                  <span className="text-body text-ink">外觀</span>
                  <ThemeSegmented />
                </div>
                <ul className="divide-y divide-line-soft">
                  {[{ href: '/learn', label: '學習' }, { href: '/help', label: '說明' }, { href: '/feedback', label: '反應區' }, ...(isAdmin ? [{ href: '/admin/status', label: '系統狀態' }] : [])].map((n) => (
                    <li key={n.href}>
                      <Link href={n.href} className="flex min-h-12 items-center text-body text-ink">
                        {n.label}
                      </Link>
                    </li>
                  ))}
                  <li>
                    <button onClick={logout} className="flex min-h-12 w-full items-center text-left text-body text-danger">
                      登出
                    </button>
                  </li>
                </ul>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
