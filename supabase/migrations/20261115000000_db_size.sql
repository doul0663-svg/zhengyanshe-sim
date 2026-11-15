-- 【編號 31】資料庫用量查詢（管理員專用）
-- (這一段 SQL 的用途與執行狀態見 supabase/SQL索引.md)
-- 31 讓系統狀態頁能顯示「資料庫已用 MB／500 MB」。只有管理員呼叫才會回傳數字，其他人一律回傳空值。
create or replace function public.db_size_mb()
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select case
    when exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
    then round(pg_database_size(current_database()) / 1024.0 / 1024.0, 1)
    else null
  end;
$$;

revoke all on function public.db_size_mb() from public, anon;
grant execute on function public.db_size_mb() to authenticated;
