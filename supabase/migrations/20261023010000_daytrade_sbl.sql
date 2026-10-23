-- 【編號 22】個股當沖與借券賣出
-- (這一段 SQL 的用途與執行狀態見 supabase/SQL索引.md)
-- 個股當日沖銷(上市,證交所 TWTB4U)與借券賣出(證交所 TWT93U)。worker 以 service role 寫入,登入者可讀。可重複執行。
create table if not exists public.daytrade_daily (
  code text not null,
  date date not null,
  shares bigint not null,        -- 當日沖銷交易成交股數
  buy_amount bigint,
  sell_amount bigint,
  primary key (code, date)
);
alter table public.daytrade_daily enable row level security;
drop policy if exists "login read" on public.daytrade_daily;
create policy "login read" on public.daytrade_daily for select to authenticated using (true);

create table if not exists public.sbl_daily (
  code text not null,
  date date not null,
  sell bigint not null,          -- 借券當日賣出(股)
  balance bigint not null,       -- 借券賣出當日餘額(股)
  primary key (code, date)
);
alter table public.sbl_daily enable row level security;
drop policy if exists "login read" on public.sbl_daily;
create policy "login read" on public.sbl_daily for select to authenticated using (true);
