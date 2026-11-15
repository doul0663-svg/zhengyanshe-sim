-- 【編號 28】反應區資料表
-- (這一段 SQL 的用途與執行狀態見 supabase/SQL索引.md)
-- 28 反應區:會員送出的問題與建議,以及管理員的處理狀態與回覆(只有伺服器端能讀寫,網頁一律透過 API)
create table if not exists public.feedback (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  category text not null default 'other',
  message text not null,
  page text,
  status text not null default 'new',
  reply text,
  created_at timestamptz not null default now(),
  handled_at timestamptz
);
create index if not exists feedback_created_idx on public.feedback (created_at desc);
create index if not exists feedback_user_idx on public.feedback (user_id, created_at desc);
alter table public.feedback enable row level security;
