-- 【編號 11】加權指數日 K
-- (這一段 SQL 的用途與執行狀態見 supabase/SQL索引.md)
-- Taiwan weighted index (TAIEX) daily OHLC, written by the worker (service role); logged-in users can read. Re-runnable.
create table if not exists public.index_daily (date date primary key, open numeric not null, high numeric not null, low numeric not null, close numeric not null);
alter table public.index_daily enable row level security;
drop policy if exists "login read" on public.index_daily;
create policy "login read" on public.index_daily for select to authenticated using (true);
