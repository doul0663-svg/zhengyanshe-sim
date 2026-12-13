'use client';

import Link from 'next/link';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { ALL_TERMS, type Term } from '@/lib/glossary';
import { lessonHref } from './data';

/**
 * 課文中的專有名詞：同一課裡第一次出現時加虛線，點一下跳出白話解釋小卡。
 * 用 GlossScope 包住一整課，scope 內共用「已標過哪些詞」的紀錄，所以同一個詞只標一次。
 */

type Scope = { owner: Map<Term, string>; lessonId: string };
const Ctx = createContext<Scope | null>(null);

export function GlossScope({ lessonId, children }: { lessonId: string; children: ReactNode }) {
  // 每次重新顯示這一課都重新開始記錄（依畫面由上到下的順序標第一次出現）
  const scope: Scope = { owner: new Map(), lessonId };
  return <Ctx.Provider value={scope}>{children}</Ctx.Provider>;
}

// 名詞與別名 → 名詞；長的詞先比對（「股價淨值比」要先於「淨值」）
const BY_WORD = new Map<string, Term>();
for (const t of ALL_TERMS) {
  if (t.auto === false) continue;
  for (const w of [t.term, ...(t.alias ?? [])]) BY_WORD.set(w, t);
}
const WORDS = [...BY_WORD.keys()].sort((a, b) => b.length - a.length);
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// 英文縮寫（MA、KD…）前後不能接英文字母，避免 MACD 裡的 MA、EPS 之類被誤判
const RE = new RegExp(WORDS.map((w) => (/^[A-Za-z]/.test(w) ? `(?<![A-Za-z])${esc(w)}(?![A-Za-z])` : esc(w))).join('|'), 'g');

/** 把一段文字裡的專有名詞換成可點的名詞 */
export function G({ id, children }: { id: string; children: string }) {
  const scope = useContext(Ctx);
  if (!scope || typeof children !== 'string') return <>{children}</>;
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of children.matchAll(RE)) {
    const t = BY_WORD.get(m[0]);
    if (!t || t.lesson === scope.lessonId) continue;
    // 每個詞只讓第一段提到它的文字標（同一段重畫時 id 一樣，仍然會標）
    const own = scope.owner.get(t);
    if (own !== undefined && own !== `${id}@${m.index}`) continue;
    scope.owner.set(t, `${id}@${m.index}`);
    if (m.index! > last) out.push(children.slice(last, m.index));
    out.push(<TermTip key={m.index} t={t} word={m[0]} />);
    last = m.index! + m[0].length;
  }
  if (last === 0) return <>{children}</>;
  out.push(children.slice(last));
  return <>{out}</>;
}

/** 名詞＋小卡。電腦滑鼠移過去或點一下都會開；手機點一下開、點別的地方關 */
export function TermTip({ t, word, lessonId }: { t: Term; word: string; lessonId?: string }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number; w: number }>({ left: 0, top: 0, w: 280 });
  const btn = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const hoverTimer = useRef<number>(0);
  const scope = useContext(Ctx);
  const here = lessonId ?? scope?.lessonId;

  const place = () => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const w = Math.min(300, innerWidth - 24);
    const left = Math.min(Math.max(12, r.left + r.width / 2 - w / 2), innerWidth - w - 12);
    // 下方空間不夠就改放在名詞上方
    setPos(innerHeight - r.bottom < 190 ? { left, bottom: innerHeight - r.top + 6, w } : { left, top: r.bottom + 6, w });
  };

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e.type === 'keydown' && (e as KeyboardEvent).key !== 'Escape') return;
      if (e.type === 'pointerdown' && (btn.current?.contains(e.target as Node) || card.current?.contains(e.target as Node))) return;
      setOpen(false);
    };
    // 捲動超過一點點才關（手指點擊時常會有幾像素的小捲動）
    const y0 = window.scrollY;
    const onScroll = () => {
      if (Math.abs(window.scrollY - y0) > 40) setOpen(false);
    };
    const onResize = () => setOpen(false);
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
    };
  }, [open]);

  const fine = () => typeof window !== 'undefined' && matchMedia('(hover: hover) and (pointer: fine)').matches;
  const enter = () => {
    if (!fine()) return;
    window.clearTimeout(hoverTimer.current);
    place();
    setOpen(true);
  };
  const leave = () => {
    if (!fine()) return;
    hoverTimer.current = window.setTimeout(() => setOpen(false), 180);
  };

  return (
    <>
      <button
        ref={btn}
        type="button"
        aria-expanded={open}
        onClick={() => {
          place();
          setOpen((o) => !o);
        }}
        onMouseEnter={enter}
        onMouseLeave={leave}
        className="inline cursor-help border-b border-dotted border-brand/70 p-0 text-inherit [font:inherit] hover:border-solid hover:text-brand"
      >
        {word}
      </button>
      {open && (
        <div
          ref={card}
          role="tooltip"
          onMouseEnter={enter}
          onMouseLeave={leave}
          style={{ left: pos.left, top: pos.top, bottom: pos.bottom, width: pos.w }}
          className="fixed z-50 rounded-lg border border-line bg-surface p-3.5 text-left shadow-lg"
        >
          <p className="font-bold text-ink">{t.term}</p>
          <p className="mt-1 text-body-sm leading-6 text-ink-soft">{t.def}</p>
          {t.lesson && t.lesson !== here && (
            <Link href={lessonHref(t.lesson)} className="mt-1.5 inline-flex min-h-9 items-center text-body-sm font-medium text-brand hover:underline">
              看完整說明 →
            </Link>
          )}
        </div>
      )}
    </>
  );
}
