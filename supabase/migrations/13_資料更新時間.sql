-- 【編號 13】資料更新時間
-- (這一段 SQL 的用途與執行狀態見 supabase/SQL索引.md)
-- Data freshness: lets any logged-in user read the last successful run time of each data job
-- (job_runs itself is admin-only). Returns job name + latest finished_at only. Re-runnable.
create or replace function public.data_freshness()
returns table(job text, finished_at timestamptz)
language sql
security definer
set search_path = public
as $$
  select job, max(finished_at) from public.job_runs where status = 'success' group by job
$$;

revoke all on function public.data_freshness() from public;
grant execute on function public.data_freshness() to authenticated;

-- Supabase grants EXECUTE to anon by default; revoke so only logged-in users can call it.
revoke execute on function public.data_freshness() from anon;
