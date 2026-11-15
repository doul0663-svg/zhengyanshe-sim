-- 【編號 01】初始結構
-- (這一段 SQL 的用途與執行狀態見 supabase/SQL索引.md)
-- 證研社模擬交易平台:初始結構
-- 執行方式:Supabase Dashboard → SQL Editor → 貼上整份 → Run

-- ============================================================
-- 1. 資料表
-- ============================================================

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  student_id text,
  role text not null default 'member' check (role in ('member', 'admin')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.seasons (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  start_date date not null,
  end_date date not null,
  initial_cash numeric(16,2) not null default 1000000 check (initial_cash > 0),
  strict_matching boolean not null default false,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);
-- 同時只能有一個進行中的賽季
create unique index seasons_one_active on public.seasons (is_active) where is_active;

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  season_id uuid not null references public.seasons(id) on delete cascade,
  cash numeric(16,2) not null check (cash >= 0),
  created_at timestamptz not null default now(),
  unique (user_id, season_id)
);

create table public.stocks (
  code text primary key,
  name text not null,
  market text not null check (market in ('tse', 'otc')),
  industry text,
  is_etf boolean not null default false,
  is_active boolean not null default true
);

-- code 不設外鍵:加權指數 t00 也存在這張表
create table public.quotes_live (
  code text primary key,
  price numeric(12,2),
  prev_close numeric(12,2),
  open numeric(12,2),
  high numeric(12,2),
  low numeric(12,2),
  volume bigint,
  bid_prices numeric(12,2)[] not null default '{}',
  bid_volumes bigint[] not null default '{}',
  ask_prices numeric(12,2)[] not null default '{}',
  ask_volumes bigint[] not null default '{}',
  limit_up numeric(12,2),
  limit_down numeric(12,2),
  quote_time text,
  updated_at timestamptz not null default now()
);

create table public.daily_bars (
  code text not null references public.stocks(code) on delete cascade,
  date date not null,
  open numeric(12,2) not null,
  high numeric(12,2) not null,
  low numeric(12,2) not null,
  close numeric(12,2) not null,
  volume bigint not null,
  primary key (code, date)
);

create table public.indicators_daily (
  code text not null references public.stocks(code) on delete cascade,
  date date not null,
  ma5 numeric, ma10 numeric, ma20 numeric, ma60 numeric,
  dif numeric, dea numeric, macd_hist numeric,
  k numeric, d numeric,
  bb_upper numeric, bb_mid numeric, bb_lower numeric,
  rsi14 numeric,
  vol_ma5 numeric, vol_ma20 numeric,
  primary key (code, date)
);

create table public.signals_daily (
  code text not null references public.stocks(code) on delete cascade,
  date date not null,
  signals jsonb not null default '[]',
  primary key (code, date)
);

create table public.chips_daily (
  code text not null references public.stocks(code) on delete cascade,
  date date not null,
  foreign_net bigint, trust_net bigint, dealer_net bigint,
  margin_balance bigint, short_balance bigint,
  primary key (code, date)
);

create table public.valuation_daily (
  code text not null references public.stocks(code) on delete cascade,
  date date not null,
  pe numeric, pb numeric, dividend_yield numeric,
  primary key (code, date)
);

create table public.monthly_revenue (
  code text not null references public.stocks(code) on delete cascade,
  year_month text not null,           -- 例:2026-09
  revenue numeric, yoy numeric, mom numeric,
  primary key (code, year_month)
);

create table public.eps_quarterly (
  code text not null references public.stocks(code) on delete cascade,
  year_quarter text not null,         -- 例:2026Q2
  eps numeric,
  primary key (code, year_quarter)
);

create table public.target_price (
  code text not null references public.stocks(code) on delete cascade,
  date date not null,
  eps_ttm numeric, low numeric, mid numeric, high numeric,
  status text not null default 'ok',  -- ok / insufficient_data / loss_making
  primary key (code, date)
);

create table public.news (
  id bigint generated always as identity primary key,
  code text references public.stocks(code) on delete cascade,
  title text not null,
  url text not null,
  source text,
  published_at timestamptz,
  sentiment text check (sentiment in ('利多', '利空', '中性')),
  unique (code, url)
);
create index news_code_time on public.news (code, published_at desc);

create table public.ai_analysis (
  code text not null references public.stocks(code) on delete cascade,
  date date not null,
  content jsonb not null,
  model text,
  created_at timestamptz not null default now(),
  primary key (code, date)
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  code text not null references public.stocks(code),
  side text not null check (side in ('buy', 'sell')),
  type text not null check (type in ('market', 'limit')),
  limit_price numeric(12,2),
  quantity bigint not null check (quantity >= 1),
  status text not null default 'pending'
    check (status in ('pending', 'filled', 'cancelled', 'expired', 'rejected')),
  reason text not null check (char_length(reason) >= 20),
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  filled_at timestamptz,
  fill_price numeric(12,2),
  fee numeric(12,2),
  tax numeric(12,2),
  reject_reason text,
  check ((type = 'limit') = (limit_price is not null))
);
create index orders_pending on public.orders (status) where status = 'pending';
create index orders_account on public.orders (account_id, created_at desc);

create table public.positions (
  account_id uuid not null references public.accounts(id) on delete cascade,
  code text not null references public.stocks(code),
  quantity bigint not null check (quantity > 0),
  avg_cost numeric(14,4) not null,
  primary key (account_id, code)
);

create table public.trade_reviews (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  code text not null references public.stocks(code),
  closed_at timestamptz not null default now(),
  realized_pnl numeric(16,2),
  review_text text,
  created_at timestamptz not null default now()
);

create table public.equity_snapshots (
  account_id uuid not null references public.accounts(id) on delete cascade,
  date date not null,
  total_equity numeric(16,2) not null,
  cash numeric(16,2) not null,
  market_value numeric(16,2) not null,
  primary key (account_id, date)
);

create table public.trading_calendar (
  date date primary key,
  is_open boolean not null,
  note text
);

create table public.watch_heartbeats (
  user_id uuid not null references public.profiles(id) on delete cascade,
  code text not null,
  last_seen timestamptz not null default now(),
  primary key (user_id, code)
);

-- Worker 任務執行紀錄(後台可查看成功/失敗)
create table public.job_runs (
  id bigint generated always as identity primary key,
  job text not null,
  status text not null check (status in ('success', 'failed')),
  message text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

-- ============================================================
-- 2. 輔助函式
-- ============================================================

-- 目前登入者是否為幹部(security definer 以避免 RLS 遞迴)
create function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin' and is_active);
$$;

create function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid();
$$;

create function public.owns_account(p_account uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from accounts where id = p_account and user_id = auth.uid());
$$;

-- 註冊時自動建立 profile(顯示名稱由註冊表單放進 user metadata)
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, display_name, student_id)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'display_name', ''), split_part(new.email, '@', 1)),
    new.raw_user_meta_data->>'student_id'
  );
  return new;
end;
$$;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================
-- 3. Row Level Security
-- ============================================================

alter table public.profiles          enable row level security;
alter table public.seasons           enable row level security;
alter table public.accounts          enable row level security;
alter table public.stocks            enable row level security;
alter table public.quotes_live       enable row level security;
alter table public.daily_bars        enable row level security;
alter table public.indicators_daily  enable row level security;
alter table public.signals_daily     enable row level security;
alter table public.chips_daily       enable row level security;
alter table public.valuation_daily   enable row level security;
alter table public.monthly_revenue   enable row level security;
alter table public.eps_quarterly     enable row level security;
alter table public.target_price      enable row level security;
alter table public.news              enable row level security;
alter table public.ai_analysis       enable row level security;
alter table public.orders            enable row level security;
alter table public.positions         enable row level security;
alter table public.trade_reviews     enable row level security;
alter table public.equity_snapshots  enable row level security;
alter table public.trading_calendar  enable row level security;
alter table public.watch_heartbeats  enable row level security;
alter table public.job_runs          enable row level security;

-- 行情與分析類:登入者可讀,寫入只有 service role(worker)
create policy "login read" on public.quotes_live      for select to authenticated using (true);
create policy "login read" on public.daily_bars       for select to authenticated using (true);
create policy "login read" on public.indicators_daily for select to authenticated using (true);
create policy "login read" on public.signals_daily    for select to authenticated using (true);
create policy "login read" on public.chips_daily      for select to authenticated using (true);
create policy "login read" on public.valuation_daily  for select to authenticated using (true);
create policy "login read" on public.monthly_revenue  for select to authenticated using (true);
create policy "login read" on public.eps_quarterly    for select to authenticated using (true);
create policy "login read" on public.target_price     for select to authenticated using (true);
create policy "login read" on public.news             for select to authenticated using (true);
create policy "login read" on public.ai_analysis      for select to authenticated using (true);
create policy "login read" on public.seasons          for select to authenticated using (true);
create policy "login read" on public.stocks           for select to authenticated using (true);
create policy "login read" on public.trading_calendar for select to authenticated using (true);

-- 幹部可管理:賽季、股票、休市日
create policy "admin write" on public.seasons for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin write" on public.stocks for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin write" on public.trading_calendar for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- profiles:登入者可讀(顯示名稱);只能改自己,且不能自行改角色與啟用狀態;幹部可改全部
create policy "login read" on public.profiles for select to authenticated using (true);
create policy "own update" on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid() and role = public.my_role());
create policy "admin update" on public.profiles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 帳戶、持股、委託:自己的 + 幹部可讀;寫入一律走函式或 service role
create policy "own or admin read" on public.accounts for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy "own or admin read" on public.positions for select to authenticated
  using (public.owns_account(account_id) or public.is_admin());
create policy "own or admin read" on public.orders for select to authenticated
  using (public.owns_account(account_id) or public.is_admin());
create policy "own read" on public.equity_snapshots for select to authenticated
  using (public.owns_account(account_id) or public.is_admin());

-- 平倉檢討:自己可讀寫
create policy "own read" on public.trade_reviews for select to authenticated
  using (public.owns_account(account_id) or public.is_admin());
create policy "own update" on public.trade_reviews for update to authenticated
  using (public.owns_account(account_id)) with check (public.owns_account(account_id));

-- 自選/觀看心跳:只能管自己的
create policy "own all" on public.watch_heartbeats for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 任務紀錄:只有幹部可看
create policy "admin read" on public.job_runs for select to authenticated using (public.is_admin());

-- ============================================================
-- 4. 下單、取消、加入賽季(security definer 函式;前端無法直接寫 orders)
-- ============================================================

-- 加入進行中的賽季,建立帳戶(已有則回傳既有帳戶)
create function public.join_active_season() returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_season seasons%rowtype;
  v_account uuid;
begin
  if auth.uid() is null then raise exception '請先登入'; end if;
  select * into v_season from seasons where is_active;
  if not found then raise exception '目前沒有進行中的賽季'; end if;
  select id into v_account from accounts where user_id = auth.uid() and season_id = v_season.id;
  if v_account is null then
    insert into accounts (user_id, season_id, cash)
    values (auth.uid(), v_season.id, v_season.initial_cash)
    returning id into v_account;
  end if;
  return v_account;
end;
$$;

-- 送出委託:檢查基本合法性與資金/持股;撮合與升降單位/漲跌停驗證由 worker 與前端共用的 shared 套件負責
create function public.place_order(
  p_account uuid, p_code text, p_side text, p_type text,
  p_quantity bigint, p_limit_price numeric, p_reason text, p_tags text[] default '{}'
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_cash numeric;
  v_est numeric;
  v_need numeric;
  v_reserved numeric;
  v_held bigint;
  v_pending_sell bigint;
  v_id uuid;
  v_quote quotes_live%rowtype;
begin
  if not owns_account(p_account) then raise exception '無權操作此帳戶'; end if;
  if not exists (select 1 from profiles where id = auth.uid() and is_active) then
    raise exception '帳號已停用';
  end if;
  if not exists (
    select 1 from accounts a join seasons s on s.id = a.season_id
    where a.id = p_account and s.is_active
      and (now() at time zone 'Asia/Taipei')::date between s.start_date and s.end_date
  ) then raise exception '此賽季未進行中'; end if;
  if not exists (select 1 from stocks where code = p_code and is_active) then
    raise exception '此股票不在可交易範圍';
  end if;
  if p_side not in ('buy', 'sell') or p_type not in ('market', 'limit') then
    raise exception '委託參數錯誤';
  end if;
  if p_quantity is null or p_quantity < 1 then raise exception '數量至少 1 股'; end if;
  if p_type = 'limit' and (p_limit_price is null or p_limit_price <= 0) then
    raise exception '限價單需填限價';
  end if;
  if char_length(coalesce(p_reason, '')) < 20 then raise exception '交易理由至少 20 字'; end if;

  select * into v_quote from quotes_live where code = p_code;

  if p_side = 'buy' then
    select cash into v_cash from accounts where id = p_account for update;
    v_est := coalesce(p_limit_price, v_quote.price, v_quote.ask_prices[1]);
    if v_est is null then raise exception '目前沒有報價,無法下市價單'; end if;
    v_need := v_est * p_quantity * 1.001425;  -- 含手續費的保守估計
    select coalesce(sum(coalesce(o.limit_price, v_est) * o.quantity * 1.001425), 0)
      into v_reserved from orders o
      where o.account_id = p_account and o.side = 'buy' and o.status = 'pending';
    if v_cash - v_reserved < v_need then raise exception '現金不足(含未成交買單預留)'; end if;
  else
    select coalesce(quantity, 0) into v_held from positions where account_id = p_account and code = p_code;
    select coalesce(sum(quantity), 0) into v_pending_sell from orders
      where account_id = p_account and code = p_code and side = 'sell' and status = 'pending';
    if coalesce(v_held, 0) - v_pending_sell < p_quantity then raise exception '持股不足(不可放空)'; end if;
  end if;

  insert into orders (account_id, code, side, type, limit_price, quantity, reason, tags)
  values (p_account, p_code, p_side, p_type, p_limit_price, p_quantity, p_reason, coalesce(p_tags, '{}'))
  returning id into v_id;
  return v_id;
end;
$$;

create function public.cancel_order(p_order uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update orders set status = 'cancelled'
  where id = p_order and status = 'pending' and owns_account(account_id);
  if not found then raise exception '找不到可取消的委託'; end if;
end;
$$;

revoke all on function public.place_order(uuid, text, text, text, bigint, numeric, text, text[]) from public, anon;
revoke all on function public.cancel_order(uuid) from public, anon;
revoke all on function public.join_active_season() from public, anon;
grant execute on function public.place_order(uuid, text, text, text, bigint, numeric, text, text[]) to authenticated;
grant execute on function public.cancel_order(uuid) to authenticated;
grant execute on function public.join_active_season() to authenticated;

-- ============================================================
-- 5. 排行榜 view(只暴露顯示名稱與績效數字)
-- ============================================================

create view public.leaderboard as
select
  a.season_id,
  p.display_name,
  coalesce(s.total_equity, a.cash) as total_equity,
  round((coalesce(s.total_equity, a.cash) / se.initial_cash - 1) * 100, 2) as return_pct,
  (select count(*) from orders o where o.account_id = a.id and o.status = 'filled') as trade_count
from accounts a
join profiles p on p.id = a.user_id and p.is_active
join seasons se on se.id = a.season_id
left join lateral (
  select total_equity from equity_snapshots e
  where e.account_id = a.id order by e.date desc limit 1
) s on true;

revoke all on public.leaderboard from anon;
grant select on public.leaderboard to authenticated;
