-- 【編號 26】AI 問答資料表
-- (這一段 SQL 的用途與執行狀態見 supabase/SQL索引.md)
-- 26 AI 問答:每人每天使用次數,以及大家問過的問題與回答(只有伺服器端能讀寫,網頁一律透過 API)
create table if not exists public.ai_usage (user_id uuid not null, day date not null, count integer not null default 0, primary key (user_id, day));
alter table public.ai_usage enable row level security;
create table if not exists public.ai_questions (
  id bigint generated always as identity primary key,
  cache_key text not null unique,
  code text not null,
  day date not null,
  question text not null,
  answer text,
  hidden boolean not null default false,
  user_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists ai_questions_code_idx on public.ai_questions (code, created_at desc);
alter table public.ai_questions enable row level security;
