-- 【編號 20】全市場三大法人金額
-- (這一段 SQL 的用途與執行狀態見 supabase/SQL索引.md)
-- 全市場三大法人買賣金額(證交所「三大法人買賣金額統計表」BFI82U),每個交易日、每類法人一列,單位:新台幣元
create table if not exists public.market_flows (
  date     date not null,
  investor text not null check (investor in ('foreign', 'foreign_dealer', 'trust', 'dealer_self', 'dealer_hedge', 'total')),
  buy      numeric(20, 0) not null,
  sell     numeric(20, 0) not null,
  net      numeric(20, 0) not null,
  primary key (date, investor)
);

alter table public.market_flows enable row level security;
drop policy if exists market_flows_read on public.market_flows;
create policy market_flows_read on public.market_flows for select to authenticated using (true);
