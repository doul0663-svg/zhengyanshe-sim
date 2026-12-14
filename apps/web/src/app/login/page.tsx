'use client';

import { APP_NAME } from '@/lib/brand';
import { BrandMark } from '@/components/BrandMark';
import { InstallButton } from '@/components/InstallButton';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';

const POINTS = ['由大盤到產業再到個股，一步步學會解讀市場', '以官方資料為主，所有數字由程式計算', 'AI 協助整理與解讀，不報明牌、不給買賣建議'];

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);

    if (mode === 'forgot') {
      // 不論這個 Email 有沒有註冊,回應都一樣,避免被拿來探測誰有帳號
      await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/login/reset` });
      setNotice('如果這個 Email 已註冊，重設密碼的信會在幾分鐘內寄到。寄件者是「K線氣象台」，信常會被放進「垃圾郵件」，收件匣沒看到請先去那裡找；找到後按「回報為非垃圾郵件」，以後的信就會進收件匣。信裡的連結一小時內有效，仍然沒收到請找社團幹部。');
      setBusy(false);
      return;
    }
    if (mode === 'login') {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setError(translate(error.message));
      else router.replace('/');
    } else {
      if (!displayName.trim()) {
        setError('請填寫顯示名稱。');
        setBusy(false);
        return;
      }
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { display_name: displayName.trim(), student_id: studentId.trim() || null, invite_code: inviteCode.trim() } },
      });
      if (error) setError(translate(error.message));
      else if (!data.session) setNotice('註冊成功，請到信箱點擊驗證連結後再登入。');
      else router.replace('/');
    }
    setBusy(false);
  }

  return (
    <div className="brand-bg min-h-screen text-white">
      <main className="mx-auto flex min-h-screen max-w-6xl flex-col justify-center gap-8 px-5 py-10 md:flex-row md:items-center md:gap-20">
        <section className="md:w-1/2">
          <BrandMark width={170} className="mb-6" />
          <p className="text-caption tracking-widest text-white/60">東吳大學證券研習社</p>
          <h1 className="mt-1.5 text-4xl font-bold leading-tight tracking-wider md:text-6xl">{APP_NAME}</h1>
          <p className="mt-3 text-body text-white/80">看盤、學習、思考。</p>
          <ul className="mt-5 hidden space-y-2.5 text-body-sm text-white/80 md:block">
            {POINTS.map((p) => (
              <li key={p} className="flex gap-2.5">
                <span className="mt-0.5 text-down" aria-hidden="true">✓</span>
                {p}
              </li>
            ))}
          </ul>
          <InstallButton className="mt-5" />
        </section>

        <section className="md:w-1/2">
          <form onSubmit={submit} className="mx-auto max-w-md overflow-hidden rounded-xl bg-surface text-ink shadow-pop">
            <div className={`flex border-b border-line text-sm ${mode === 'forgot' ? 'hidden' : ''}`} role="tablist">
              {(['login', 'register'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={mode === m}
                  onClick={() => {
                    setMode(m);
                    setError(null);
                    setNotice(null);
                  }}
                  className={`min-h-12 flex-1 py-3 font-medium transition-colors ${mode === m ? 'border-b-2 border-brand bg-surface text-brand' : 'bg-sunken text-ink-soft hover:text-ink'}`}
                >
                  {m === 'login' ? '登入' : '註冊'}
                </button>
              ))}
            </div>
            <div className="space-y-4 p-5">
              {mode === 'register' && (
                <>
                  <Field label="顯示名稱">
                    <input className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
                  </Field>
                  <Field label="邀請碼" hint="向社團幹部索取">
                    <input className="input num uppercase" value={inviteCode} onChange={(e) => setInviteCode(e.target.value)} required autoComplete="off" />
                  </Field>
                  <Field label="學號（選填）">
                    <input className="input" value={studentId} onChange={(e) => setStudentId(e.target.value)} />
                  </Field>
                </>
              )}
              {mode === 'forgot' && (
                <div className="space-y-1">
                  <p className="text-body font-medium">重設密碼</p>
                  <p className="text-body-sm text-ink-mute">輸入註冊時的 Email，我們會寄一封重設密碼的信給你。</p>
                </div>
              )}
              <Field label="Email">
                <input className={`input ${error ? 'input-error' : ''}`} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </Field>
              {mode !== 'forgot' && (
              <Field label="密碼" hint={mode === 'register' ? '至少 6 個字元' : undefined}>
                  <div className="relative">
                    <input
                      className={`input pr-14 ${error ? 'input-error' : ''}`}
                      type={showPw ? 'text' : 'password'}
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                    <button type="button" onClick={() => setShowPw((v) => !v)} className="absolute inset-y-0 right-0 px-3 text-body-sm text-ink-mute hover:text-brand" aria-label={showPw ? '隱藏密碼' : '顯示密碼'}>
                      {showPw ? '隱藏' : '顯示'}
                    </button>
                  </div>
                </Field>
              )}
              {mode === 'login' && (
                <button type="button" onClick={() => { setMode('forgot'); setError(null); setNotice(null); }} className="-mt-2 text-body-sm text-brand hover:underline">
                  忘記密碼？
                </button>
              )}
              {mode === 'forgot' && (
                <button type="button" onClick={() => { setMode('login'); setError(null); setNotice(null); }} className="text-body-sm text-brand hover:underline">
                  ← 回登入
                </button>
              )}

              {error && (
                <p role="alert" className="alert-danger">
                  {error}
                </p>
              )}
              {notice && (
                <p role="status" className="alert-info">
                  {notice}
                </p>
              )}
              <button className="btn-primary w-full" disabled={busy}>
                {busy && (
                  <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.3" strokeWidth="3" />
                    <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                  </svg>
                )}
                {busy ? '處理中' : mode === 'login' ? '登入' : mode === 'forgot' ? '寄送重設信' : '建立帳號'}
              </button>
            </div>
          </form>
          <p className="mx-auto mt-4 max-w-md text-center text-caption text-white/55">資料僅供學習參考，不構成投資建議。</p>
        </section>
      </main>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-body-sm font-medium text-ink-soft">
        {label}
        {hint && <span className="ml-2 font-normal text-ink-mute">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

function translate(msg: string): string {
  if (/invalid login credentials/i.test(msg)) return 'Email 或密碼不正確。';
  if (/already registered/i.test(msg)) return '這個 Email 已經註冊過，請直接登入。';
  if (/email not confirmed/i.test(msg)) return '尚未驗證 Email，請先到信箱點擊驗證連結。';
  if (/database error saving new user/i.test(msg)) return '註冊失敗：請確認邀請碼是否正確。';
  if (/rate limit/i.test(msg)) return '嘗試次數過多，請稍後再試。';
  if (/password/i.test(msg)) return '密碼不符合規則，請至少使用 6 個字元。';
  return msg;
}
