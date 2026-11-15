-- 【編號 12】美股指數日 K
-- (這一段 SQL 的用途與執行狀態見 supabase/SQL索引.md)
-- US stock index daily OHLC (S&P 500, SOX, Nasdaq Composite, Russell 2000), written by the worker (service role); logged-in users can read. Re-runnable.
create table if not exists public.us_index_daily (symbol text not null, date date not null, open numeric not null, high numeric not null, low numeric not null, close numeric not null, primary key (symbol, date));
alter table public.us_index_daily enable row level security;
drop policy if exists "login read" on public.us_index_daily;
create policy "login read" on public.us_index_daily for select to authenticated using (true);
