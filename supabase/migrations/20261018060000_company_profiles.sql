-- 【編號 07】舊版公司概況(已被 17 取代)
-- (這一段 SQL 的用途與執行狀態見 supabase/SQL索引.md)
-- 公司概況:所屬集團/母子公司、產業地位、核心產品、主要競爭者、護城河。
-- 內容由 AI 查公開資料整理成草稿(每一項附來源),幹部審核通過(approved)後才對社員顯示。
-- 草稿與審核狀態只有幹部看得到;社員只能讀 approved。

create table if not exists public.company_profiles (
  code text primary key references public.stocks(code) on delete cascade,
  group_name text,
  parent text,
  subsidiaries jsonb not null default '[]',
  industry_position text not null,
  core_products text not null,
  competitors jsonb not null default '[]',
  moat jsonb not null default '[]',
  moat_summary text not null,
  sources jsonb not null default '[]',
  status text not null default 'draft' check (status in ('draft', 'approved')),
  drafted_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz
);

alter table public.company_profiles enable row level security;

-- 社員只能讀已核准的;幹部讀全部(含草稿)。寫入只由 worker(service role)與下面的審核函式進行。
create policy "read approved or admin" on public.company_profiles
  for select to authenticated using (status = 'approved' or public.is_admin());

-- 幹部核准或退回:同時記錄審核者與時間
create or replace function public.review_company_profile(p_code text, p_approve boolean)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '只有幹部可以審核'; end if;
  update company_profiles
    set status = case when p_approve then 'approved' else 'draft' end,
        reviewed_by = auth.uid(),
        reviewed_at = now()
    where code = p_code;
  if not found then raise exception '找不到這檔股票的公司概況'; end if;
end;
$$;

revoke all on function public.review_company_profile(text, boolean) from public, anon;
grant execute on function public.review_company_profile(text, boolean) to authenticated;
