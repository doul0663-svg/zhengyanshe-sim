'use client';

import { useEffect, useState } from 'react';
import { fmtDateTime } from '@/lib/format';

interface Member {
  name: string;
  studentId: string | null;
  email: string;
  role: string;
  active: boolean;
  createdAt: string;
}

/** 管理員專用:會員名單(顯示名稱、學號、Email、註冊時間)。資料由伺服器端 API 提供,一般會員看不到。 */
export function MemberList() {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    fetch('/api/admin/members')
      .then(async (r) => {
        if (!r.ok) throw new Error(r.status === 403 ? '只有管理員能看' : `讀取失敗(${r.status})`);
        return (await r.json()) as { members: Member[] };
      })
      .then((j) => alive && setMembers(j.members))
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, []);
  return (
    <section className="card space-y-3 p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-bold">會員名單</h2>
        <p className="text-[13px] text-ink-faint">{members ? `共 ${members.length} 人 · 只有管理員看得到` : ''}</p>
      </div>
      {error && <p className="text-sm text-amber-700">{error}</p>}
      {!members && !error && <div className="sk-card" role="status" aria-label="載入中" />}
      {members && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-[15px]">
            <thead>
              <tr className="border-b border-line text-left text-[13px] text-ink-faint">
                <th className="py-2 font-normal">顯示名稱</th>
                <th className="font-normal">學號</th>
                <th className="font-normal">Email</th>
                <th className="font-normal">註冊時間</th>
                <th className="font-normal">身分</th>
              </tr>
            </thead>
            <tbody>
              {members.map((m, i) => (
                <tr key={i} className="border-b border-line/60">
                  <td className="py-2 pr-3 font-medium">{m.name}</td>
                  <td className="num pr-3">{m.studentId ?? <span className="text-ink-faint">未填</span>}</td>
                  <td className="pr-3 text-ink-soft">{m.email}</td>
                  <td className="num pr-3 text-ink-soft">{fmtDateTime(m.createdAt)}</td>
                  <td>{m.role === 'admin' ? '管理員' : '會員'}{m.active ? '' : '(已停用)'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
