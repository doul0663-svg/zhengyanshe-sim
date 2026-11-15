-- 【編號 08】市場總覽資料表
-- (這一段 SQL 的用途與執行狀態見 supabase/SQL索引.md)
-- 市場總覽:台指期日夜盤、期貨籌碼(Put/Call Ratio、法人期貨部位)、總體經濟日曆。
-- 行情與籌碼由 worker 寫入(service role);總經事件的「預期值」由幹部手動輸入並註明出處。
-- 登入者只能讀;只有幹部能改預期值。

-- 台指期(及其他期貨)每日行情,日盤與夜盤分開存
create table if not exists public.futures_daily (
  trade_date date not null,
  contract text not null,                 -- 例:TX(台指期)
  session text not null check (session in ('day', 'night')),
  open numeric,
  high numeric,
  low numeric,
  close numeric,
  settle numeric,
  volume bigint,
  open_interest bigint,
  primary key (trade_date, contract, session)
);

-- 選擇權 Put/Call Ratio(成交量比、未平倉量比)
create table if not exists public.options_pcr (
  trade_date date primary key,
  put_volume bigint,
  call_volume bigint,
  pcr_volume numeric,                     -- 賣權成交量 ÷ 買權成交量
  put_oi bigint,
  call_oi bigint,
  pcr_oi numeric                          -- 賣權未平倉 ÷ 買權未平倉
);

-- 三大法人期貨未平倉(淨部位,口)
create table if not exists public.futures_institutional (
  trade_date date not null,
  contract text not null,
  investor text not null check (investor in ('foreign', 'trust', 'dealer')),
  long_oi bigint,
  short_oi bigint,
  net_oi bigint,
  primary key (trade_date, contract, investor)
);

-- 總體經濟事件(美國非農、CPI、FOMC 等):公布時間、前值、預期值、實際值
create table if not exists public.macro_events (
  id uuid primary key default gen_random_uuid(),
  event_key text not null,                -- 例:us_nfp、us_cpi,用來對應資料來源
  title text not null,
  country text not null default 'US',
  release_at timestamptz not null,        -- 公布時間(UTC 存放,畫面轉台北時間)
  importance smallint not null default 2 check (importance between 1 and 3),
  unit text,
  previous numeric,
  forecast numeric,                       -- 預期值(市場共識),由幹部手動輸入
  forecast_source text,                   -- 預期值出處,例:彭博共識
  actual numeric,
  source text,                            -- 實際值出處
  updated_at timestamptz not null default now(),
  unique (event_key, release_at)
);
create index if not exists macro_events_release_idx on public.macro_events (release_at);

alter table public.futures_daily enable row level security;
alter table public.options_pcr enable row level security;
alter table public.futures_institutional enable row level security;
alter table public.macro_events enable row level security;

create policy "login read" on public.futures_daily for select to authenticated using (true);
create policy "login read" on public.options_pcr for select to authenticated using (true);
create policy "login read" on public.futures_institutional for select to authenticated using (true);
create policy "login read" on public.macro_events for select to authenticated using (true);

-- 幹部只能透過這個函式填預期值與出處,不能改其他欄位
create or replace function public.set_macro_forecast(p_id uuid, p_forecast numeric, p_source text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception '只有幹部可以輸入預期值'; end if;
  if p_forecast is not null and (p_source is null or length(trim(p_source)) = 0) then
    raise exception '輸入預期值時必須註明出處';
  end if;
  update public.macro_events
     set forecast = p_forecast, forecast_source = p_source, updated_at = now()
   where id = p_id;
end;
$$;
