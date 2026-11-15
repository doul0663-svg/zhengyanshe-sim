-- 【編號 05】型態歷史統計
-- (這一段 SQL 的用途與執行狀態見 supabase/SQL索引.md)
-- 型態歷史統計:每種型態在資料期間內出現幾次、出現後 N 個交易日的平均報酬與上漲比例。
-- pattern_key = '_baseline' 的那一列是「所有交易日」的基準值,用來比較型態之後的表現是否真的和平常不同。
-- 由 worker 計算並整批寫入(service role);登入者只能讀。

create table if not exists public.pattern_stats (
  pattern_key text primary key,
  name text not null,
  direction text,
  n integer not null,
  avg_ret numeric,          -- 出現後 horizon 個交易日的平均報酬(%)
  up_rate numeric,          -- 出現後 horizon 個交易日上漲的比例(0 ~ 1)
  horizon integer not null default 5,
  stocks integer not null,  -- 統計涵蓋的股票檔數
  computed_at timestamptz not null default now()
);

alter table public.pattern_stats enable row level security;

create policy "login read" on public.pattern_stats for select to authenticated using (true);
