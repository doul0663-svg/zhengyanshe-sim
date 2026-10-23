-- 【編號 10】全市場熱力圖
-- (這一段 SQL 的用途與執行狀態見 supabase/SQL索引.md)
-- 全市場熱力圖:每個交易日一列,stocks 欄是整個上市市場的精簡陣列
-- [代號, 簡稱, 產業別代碼, 收盤, 前收, 成交金額, 外資買賣超(張), 投信, 自營商]。
-- 由 worker 寫入(service role),只保留最近約兩週;登入者只能讀。可重複執行。

create table if not exists public.market_heatmap (
  date date primary key,
  stocks jsonb not null,
  computed_at timestamptz not null default now()
);

alter table public.market_heatmap enable row level security;

drop policy if exists "login read" on public.market_heatmap;
create policy "login read" on public.market_heatmap for select to authenticated using (true);
