-- 【編號 15】AI 分析工作佇列
-- (這一段 SQL 的用途與執行狀態見 supabase/SQL索引.md)
-- AI 分析的工作佇列:網站把「要問 AI 的內容」排進來,由手機(或電腦)上的分析程式用訂閱登入狀態的 Claude Code 處理後寫回結果。
create table if not exists public.ai_jobs (
  cache_key text primary key,
  layer text not null,
  system_prompt text,
  prompt text,
  status text not null default 'pending' check (status in ('pending', 'running', 'done', 'error')),
  content text,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ai_jobs_status_idx on public.ai_jobs (status, created_at);

alter table public.ai_jobs enable row level security;

drop policy if exists ai_jobs_read on public.ai_jobs;
create policy ai_jobs_read on public.ai_jobs for select to authenticated using (true);

drop policy if exists ai_jobs_insert on public.ai_jobs;
create policy ai_jobs_insert on public.ai_jobs for insert to authenticated with check (true);

drop policy if exists ai_jobs_update on public.ai_jobs;
create policy ai_jobs_update on public.ai_jobs for update to authenticated using (true) with check (true);
