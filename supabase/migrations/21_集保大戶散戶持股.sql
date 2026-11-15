-- 【編號 21】集保大戶散戶持股
-- (這一段 SQL 的用途與執行狀態見 supabase/SQL索引.md)
-- 集保股權分散表(每週):千張大戶、400 張大戶、10 張以下散戶的持股比例與持有人數。worker 以 service role 寫入,登入者可讀。可重複執行。
create table if not exists public.holders_weekly (
  code text not null,
  data_date date not null,
  big1000 numeric not null,
  big400 numeric not null,
  retail numeric not null,
  holders integer not null,
  primary key (code, data_date)
);
alter table public.holders_weekly enable row level security;
drop policy if exists "login read" on public.holders_weekly;
create policy "login read" on public.holders_weekly for select to authenticated using (true);
