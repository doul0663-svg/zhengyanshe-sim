-- 【編號 14】AI 分析快取
-- (這一段 SQL 的用途與執行狀態見 supabase/SQL索引.md)
-- AI 分析的快取:同一層(大盤 / 產業 / 個股)、同一天、同一對象只呼叫一次 AI,之後直接讀這裡。
create table if not exists public.ai_analyses (
  cache_key text primary key,
  layer text not null check (layer in ('market', 'industry', 'stock')),
  content text not null,
  model text not null,
  input_tokens integer,
  output_tokens integer,
  created_at timestamptz not null default now()
);

create index if not exists ai_analyses_created_idx on public.ai_analyses (created_at);

alter table public.ai_analyses enable row level security;

drop policy if exists ai_analyses_read on public.ai_analyses;
create policy ai_analyses_read on public.ai_analyses for select to authenticated using (true);

drop policy if exists ai_analyses_insert on public.ai_analyses;
create policy ai_analyses_insert on public.ai_analyses for insert to authenticated with check (true);

drop policy if exists ai_analyses_update on public.ai_analyses;
create policy ai_analyses_update on public.ai_analyses for update to authenticated using (true) with check (true);
