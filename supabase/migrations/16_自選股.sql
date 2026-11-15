-- 【編號 16】自選股
-- (這一段 SQL 的用途與執行狀態見 supabase/SQL索引.md)
-- 自選股:每個使用者自己的清單,只有本人讀寫得到。
create table if not exists public.watchlist (
  user_id uuid not null references auth.users (id) on delete cascade,
  code text not null references public.stocks (code) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, code)
);

alter table public.watchlist enable row level security;

drop policy if exists watchlist_select on public.watchlist;
create policy watchlist_select on public.watchlist for select to authenticated using (user_id = auth.uid());

drop policy if exists watchlist_insert on public.watchlist;
create policy watchlist_insert on public.watchlist for insert to authenticated with check (user_id = auth.uid());

drop policy if exists watchlist_delete on public.watchlist;
create policy watchlist_delete on public.watchlist for delete to authenticated using (user_id = auth.uid());
