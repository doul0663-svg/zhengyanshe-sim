-- 【編號 09】總經歷史序列
-- (這一段 SQL 的用途與執行狀態見 supabase/SQL索引.md)
-- 總體經濟歷史序列:給「總體經濟」頁的走勢圖用(非農變動、失業率、CPI 年增率/月增率、FOMC 利率上限)。
-- 由 worker 寫入(service role);登入者只能讀。可重複執行。

create table if not exists public.macro_series (
  series_key text not null,      -- 例:nfp、unrate、cpi_yoy、cpi_mom、fomc
  ref text not null,             -- 資料所屬月份 YYYY-MM;FOMC 為決策日 YYYY-MM-DD
  value numeric not null,
  updated_at timestamptz not null default now(),
  primary key (series_key, ref)
);

alter table public.macro_series enable row level security;

drop policy if exists "login read" on public.macro_series;
create policy "login read" on public.macro_series for select to authenticated using (true);
