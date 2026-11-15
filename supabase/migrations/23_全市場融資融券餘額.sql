-- 【編號 23】全市場融資融券餘額
-- (這一段 SQL 的用途與執行狀態見 supabase/SQL索引.md)
-- 23 全市場融資融券餘額:每天上市市場的融資餘額、融券餘額(張)與融資金額(仟元)(證交所 MI_MARGN 信用交易統計)
create table if not exists public.market_margin (date date primary key, margin_lots bigint not null, short_lots bigint not null, margin_amount_k bigint not null);
alter table public.market_margin enable row level security;
drop policy if exists "login read" on public.market_margin;
create policy "login read" on public.market_margin for select to authenticated using (true);
