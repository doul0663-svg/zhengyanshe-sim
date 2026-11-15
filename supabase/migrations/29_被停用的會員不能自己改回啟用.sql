-- 【編號 29】被停用的會員不能自己改回啟用
-- (這一段 SQL 的用途與執行狀態見 supabase/SQL索引.md)
-- 29 原本會員只能改自己的資料、不能改角色，但沒鎖「啟用狀態」，被停用的人可以自己把 is_active 改回 true。這裡補上。
create or replace function public.my_is_active() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_active from profiles where id = auth.uid()), false);
$$;

drop policy if exists "own update" on public.profiles;
create policy "own update" on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid() and role = public.my_role() and is_active = public.my_is_active());
