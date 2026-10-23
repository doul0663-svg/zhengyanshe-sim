-- 【編號 18】公司資料第二版
-- (這一段 SQL 的用途與執行狀態見 supabase/SQL索引.md)
-- 公司簡介 v2:市值需要「已發行股數」;子公司表加「關係」(子公司/孫公司/轉投資)。
-- 護城河與主要競爭者不再顯示(欄位保留但不使用,避免動到既有資料)。
alter table public.company_basic add column if not exists issued_shares bigint;
alter table public.company_subsidiaries add column if not exists relation text;

-- 匯入子公司:新增 relation 欄位(沒給就是 null)
create or replace function public.import_subsidiaries(p_parent text, p_year smallint, p jsonb)
returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  delete from company_subsidiaries where parent_id = p_parent and source_year = p_year;
  insert into company_subsidiaries (parent_id, sub_name, sub_stock_id, stake, consolidated, business, source, source_year, relation)
  select p_parent, x.sub_name, x.sub_stock_id, x.stake, x.consolidated, x.business, coalesce(x.source, p_year || ' 年度合併財報附註'), p_year, x.relation
  from jsonb_to_recordset(p) as x(sub_name text, sub_stock_id text, stake numeric, consolidated boolean, business text, source text, relation text);
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.import_subsidiaries(text, smallint, jsonb) from public, anon, authenticated;
