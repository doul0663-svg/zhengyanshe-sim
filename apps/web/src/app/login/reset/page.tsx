'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { APP_NAME } from '@/lib/brand';
import { supabase } from '@/lib/supabase/client';

/** 重設密碼:從信裡的連結進來,設定新密碼後直接登入。 */
export default function ResetPasswordPage() {
  const router = useRouter();
  const [ready, setReady] = useState<boolean | null>(null);
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 新格式的信件連結帶 token_hash，任何瀏覽器打開都能用；等按下按鈕才驗證，避免信箱的連結掃描先把它用掉
  const [tokenHash, setTokenHash] = useState<string | null>(null);

  // 信裡的連結帶著一次性驗證碼,瀏覽器端會自動換成登入狀態;等一下再確認有沒有拿到
  useEffect(() => {
    const th = new URLSearchParams(window.location.search).get('token_hash');
    if (th) {
      setTokenHash(th);
      setReady(true);
      return;
    }
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') setReady(true);
    });
    const t = setTimeout(async () => {
      const { data } = await supabase.auth.getSession();
      setReady((cur) => cur ?? !!data.session);
    }, 1500);
    return () => {
      sub.subscription.unsubscribe();
      clearTimeout(t);
    };
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 6) return setError('密碼請至少使用 6 個字元。');
    if (password !== again) return setError('兩次輸入的密碼不一樣。');
    setBusy(true);
    if (tokenHash) {
      const { error: vErr } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'recovery' });
      if (vErr) {
        setBusy(false);
        setTokenHash(null);
        setReady(false);
        return;
      }
      setTokenHash(null);
    }
    const { error: err } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (err) return setError(/different from the old/i.test(err.message) ? '新密碼不能和舊密碼相同。' : '更新失敗，請重新從信裡的連結進來再試一次。');
    router.replace('/');
  }

  return (
    <div className="brand-bg min-h-screen text-white">
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5 py-10">
        <h1 className="mb-1 text-2xl font-bold tracking-wider">{APP_NAME}</h1>
        <p className="mb-5 text-body text-white/70">重設密碼</p>
        <div className="card p-6 text-ink">
          {ready === null ? (
            <p role="status" className="text-body text-ink-soft">
              確認連結中…
            </p>
          ) : !ready ? (
            <div className="space-y-3">
              <p className="alert-warn">這個連結已經失效或已經用過（連結一小時內有效，而且只能用一次）。請回登入頁重新按「忘記密碼」，用最新寄出的那封信再試一次。</p>
              <button onClick={() => router.replace('/login')} className="btn-primary w-full">
                回登入頁
              </button>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <label className="block">
                <span className="mb-1 block text-body-sm font-medium text-ink-soft">新密碼<span className="ml-2 font-normal text-ink-mute">至少 6 個字元</span></span>
                <input className="input" type={showPw ? 'text' : 'password'} autoComplete="new-password" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} required />
              </label>
              <label className="block">
                <span className="mb-1 block text-body-sm font-medium text-ink-soft">再輸入一次</span>
                <input className="input" type={showPw ? 'text' : 'password'} autoComplete="new-password" minLength={6} value={again} onChange={(e) => setAgain(e.target.value)} required />
              </label>
              <label className="flex items-center gap-2 text-body-sm text-ink-soft">
                <input type="checkbox" checked={showPw} onChange={(e) => setShowPw(e.target.checked)} />
                顯示密碼
              </label>
              {error && (
                <p role="alert" className="alert-danger">
                  {error}
                </p>
              )}
              <button className="btn-primary w-full" disabled={busy}>
                {busy ? '處理中' : '設定新密碼並登入'}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
