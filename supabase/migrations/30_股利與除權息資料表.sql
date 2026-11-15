-- 【編號 30】股利與除權息資料表
-- (這一段 SQL 的用途與執行狀態見 supabase/SQL索引.md)
-- 30 股利分派決議(證交所官方,上市公司)與除權除息預告(證交所、櫃買官方),登入會員可讀,只有伺服器工作能寫入
create table if not exists public.dividends (
  code text not null,
  dividend_year text not null,
  period text not null,
  term text not null default '',
  status text,
  board_date date,
  agm_date date,
  cash numeric,
  stock numeric,
  updated_at timestamptz not null default now(),
  primary key (code, dividend_year, period, term)
);
create index if not exists dividends_code_idx on public.dividends (code, dividend_year desc);

create table if not exists public.ex_dividend_notice (
  code text not null,
  ex_date date not null,
  kind text,
  cash numeric,
  stock_ratio numeric,
  primary key (code, ex_date)
);
create index if not exists ex_dividend_notice_code_idx on public.ex_dividend_notice (code, ex_date desc);

alter table public.dividends enable row level security;
alter table public.ex_dividend_notice enable row level security;

drop policy if exists "login read" on public.dividends;
create policy "login read" on public.dividends for select to authenticated using (true);
drop policy if exists "login read" on public.ex_dividend_notice;
create policy "login read" on public.ex_dividend_notice for select to authenticated using (true);
