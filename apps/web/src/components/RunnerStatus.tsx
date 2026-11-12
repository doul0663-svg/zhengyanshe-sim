'use client';

import { useEffect, useState } from 'react';

/** 管理員專用:AI 分析處理程式(在管理員電腦上執行)有沒有在跑。每 15 秒更新一次。 */
export function RunnerStatus() {
  const [s, setS] = useState<{ alive: boolean; ageSeconds: number | null } | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () =>
      void fetch('/api/ai-analysis?runner=1')
        .then((r) => (r.ok ? (r.json() as Promise<{ alive: boolean; ageSeconds: number | null }>) : null))
        .then((j) => alive && setS(j))
        .catch(() => undefined);
    load();
    const id = setInterval(load, 15_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);
  return (
    <section className="card space-y-2 p-5 sm:p-6">
      <h2 className="text-xl font-bold">AI 分析處理程式</h2>
      {!s ? (
        <p className="text-[15px] text-ink-faint">讀取中…</p>
      ) : s.alive ? (
        <p className="text-[15px] leading-7">
          <span className="mr-2 rounded bg-green-100 px-2 py-0.5 text-sm font-medium text-down">運作中</span>
          最近一次回報在 {s.ageSeconds} 秒前,使用者按下分析會馬上被處理。
        </p>
      ) : (
        <p className="text-[15px] leading-7">
          <span className="mr-2 rounded bg-red-100 px-2 py-0.5 text-sm font-medium text-up">已停止</span>
          {s.ageSeconds === null ? '從來沒有回報過。' : `上一次回報在 ${Math.round(s.ageSeconds / 60)} 分鐘前。`}
          使用者按下分析後會一直排隊。請到電腦的「證研社模擬交易 → scripts → pc」資料夾,連點兩下 <b>start-ai-runner.cmd</b> 重新啟動(它在背景執行,不會跳出視窗)。
        </p>
      )}
    </section>
  );
}
