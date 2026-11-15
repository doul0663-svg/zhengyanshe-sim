-- 【編號 19】原油公債與自選股分類
-- (這一段 SQL 的用途與執行狀態見 supabase/SQL索引.md)
-- 原油(期貨與現貨)、美國公債殖利率、自選股分類

-- 1. 原油與商品日資料。symbol:wti_fut / brent_fut(期貨近月,Yahoo)、wti_spot / brent_spot(現貨,美國能源資訊署 EIA)
create table if not exists public.commodity_daily (
  symbol text not null,
  date   date not null,
  open   numeric(12, 4),
  high   numeric(12, 4),
  low    numeric(12, 4),
  close  numeric(12, 4) not null,
  volume numeric(18, 0),
  primary key (symbol, date)
);

-- 2. 美國公債殖利率(美國財政部每日公布的 Par Yield Curve),tenor:1m 3m 6m 1y 2y 3y 5y 7y 10y 20y 30y
create table if not exists public.treasury_yields (
  date   date not null,
  tenor  text not null,
  yield  numeric(6, 3) not null,
  primary key (date, tenor)
);

alter table public.commodity_daily enable row level security;
alter table public.treasury_yields enable row level security;
drop policy if exists commodity_daily_read on public.commodity_daily;
create policy commodity_daily_read on public.commodity_daily for select to authenticated using (true);
drop policy if exists treasury_yields_read on public.treasury_yields;
create policy treasury_yields_read on public.treasury_yields for select to authenticated using (true);

-- 3. 自選股分類:每檔股票可以放進一個自己取名的分類;分類本身另存一張表,空的分類也會保留
alter table public.watchlist add column if not exists group_name text;

create table if not exists public.watchlist_groups (
  user_id    uuid not null references auth.users (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 30),
  created_at timestamptz not null default now(),
  primary key (user_id, name)
);
alter table public.watchlist_groups enable row level security;
drop policy if exists watchlist_groups_select on public.watchlist_groups;
create policy watchlist_groups_select on public.watchlist_groups for select to authenticated using (user_id = auth.uid());
drop policy if exists watchlist_groups_insert on public.watchlist_groups;
create policy watchlist_groups_insert on public.watchlist_groups for insert to authenticated with check (user_id = auth.uid());
drop policy if exists watchlist_groups_update on public.watchlist_groups;
create policy watchlist_groups_update on public.watchlist_groups for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists watchlist_groups_delete on public.watchlist_groups;
create policy watchlist_groups_delete on public.watchlist_groups for delete to authenticated using (user_id = auth.uid());

-- 自選股本身原本只能讀、加、刪;換分類需要更新
drop policy if exists watchlist_update on public.watchlist;
create policy watchlist_update on public.watchlist for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
