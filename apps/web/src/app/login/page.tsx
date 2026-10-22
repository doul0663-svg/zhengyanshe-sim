'use client';

import { APP_NAME } from '@/lib/brand';
import { InstallButton } from '@/components/InstallButton';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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

    if (mode === 'login') {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setError(translate(error.message));
      else router.replace('/');
    } else {
      if (!displayName.trim()) {
        setError('請填寫顯示名稱,排行榜上會顯示這個名字。');
        setBusy(false);
        return;
      }
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { display_name: displayName.trim(), student_id: studentId.trim() || null, invite_code: inviteCode.trim() } },
      });
      if (error) setError(translate(error.message));
      else if (!data.session) setNotice('註冊成功,請到信箱點擊驗證連結後再登入。');
      else router.replace('/');
    }
    setBusy(false);
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col justify-center gap-10 px-4 py-10 md:flex-row md:items-center md:gap-16">
      <section className="md:w-1/2">
        <p className="label">東吳大學證券研習社</p>
        <h1 className="mt-2 text-4xl font-bold leading-tight md:text-5xl">{APP_NAME}</h1>
        <InstallButton className="mt-4" />
        <p className="mt-5 max-w-sm text-sm leading-relaxed text-ink-soft">
          看盤、技術分析、籌碼與總體經濟,由大盤到產業再到個股,一步一步練習解讀市場——重點是學會思考,不是猜明牌。
        </p>
      </section>

      <section className="md:w-1/2">
        <form onSubmit={submit} className="card mx-auto max-w-sm overflow-hidden">
          <div className="flex border-b border-line text-sm">
            {(['login', 'register'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMode(m);
                  setError(null);
                  setNotice(null);
                }}
                className={`flex-1 py-3 font-medium ${mode === m ? 'bg-white text-brand' : 'bg-paper text-ink-soft'}`}
              >
                {m === 'login' ? '登入' : '註冊'}
              </button>
            ))}
          </div>
          <div className="space-y-4 p-5">
            {mode === 'register' && (
              <>
                <Field label="顯示名稱" hint="排行榜上顯示的名字">
                  <input className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
                </Field>
                <Field label="邀請碼" hint="向社團幹部索取">
                  <input className="input num uppercase" value={inviteCode} onChange={(e) => setInviteCode(e.target.value)} required autoComplete="off" />
                </Field>
                <Field label="學號(選填)">
                  <input className="input" value={studentId} onChange={(e) => setStudentId(e.target.value)} />
                </Field>
              </>
            )}
            <Field label="Email">
              <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </Field>
            <Field label="密碼" hint={mode === 'register' ? '至少 6 個字元' : undefined}>
              <input
                className="input"
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </Field>
            {error && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-up">{error}</p>}
            {notice && <p role="status" className="rounded-md bg-blue-50 px-3 py-2 text-sm text-brand">{notice}</p>}
            <button className="btn-primary w-full" disabled={busy}>
              {busy ? '處理中…' : mode === 'login' ? '登入' : '建立帳號'}
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-ink-soft">
        {label}
        {hint && <span className="ml-2 font-normal text-ink-faint">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

function translate(msg: string): string {
  if (/invalid login credentials/i.test(msg)) return 'Email 或密碼不正確。';
  if (/already registered/i.test(msg)) return '這個 Email 已經註冊過,請直接登入。';
  if (/email not confirmed/i.test(msg)) return '尚未驗證 Email,請先到信箱點擊驗證連結。';
  if (/database error saving new user/i.test(msg)) return '註冊失敗:請確認邀請碼是否正確。';
  if (/rate limit/i.test(msg)) return '嘗試次數過多,請稍後再試。';
  if (/password/i.test(msg)) return '密碼不符合規則,請至少使用 6 個字元。';
  return msg;
}
