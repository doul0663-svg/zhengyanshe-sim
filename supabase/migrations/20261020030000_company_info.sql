-- 【編號 17】公司基本資料與簡介
-- (這一段 SQL 的用途與執行狀態見 supabase/SQL索引.md)
-- 公司簡介(官方資料來源版)。取代舊的 company_profiles(AI 草稿 + 幹部核准制)。
-- 分層:company_basic(全市場,證交所/櫃買 OpenAPI 每週同步)→ company_subsidiaries(財報附註表格轉錄)
--      → company_profile(年報章節整理的敘述,標示 AI 草稿)→ profile_requests(使用者申請佇列)

-- 0. 刪除舊的審核制資料表與函式(使用者要求舊資料全部刪除)
drop function if exists public.review_company_profile(text, boolean);
drop table if exists public.company_profiles cascade;

-- 1. 全市場基本資料
create table if not exists public.company_basic (
  stock_id         varchar(10) primary key,
  name             text not null,
  short_name       text not null,
  market           varchar(5) not null check (market in ('TWSE', 'TPEx')),
  industry         text,
  chairman         text,
  general_manager  text,
  established_date date,
  listed_date      date,
  capital          bigint,
  website          text,
  updated_at       timestamptz not null default now()
);

-- 2. 子公司與持股:只從財報附註表格轉錄,數字不經 AI 推論
create table if not exists public.company_subsidiaries (
  id            bigserial primary key,
  parent_id     varchar(10) not null references public.company_basic (stock_id) on delete cascade,
  sub_name      text not null,
  sub_stock_id  varchar(10),
  stake         numeric(5, 2),
  consolidated  boolean,
  business      text,
  source        text not null,
  source_year   smallint not null,
  unique (parent_id, sub_name, source_year)
);
create index if not exists idx_subs_parent on public.company_subsidiaries (parent_id, source_year desc);

-- 3. AI 生成的敘述內容:一家公司一列,年報更新時覆寫
create table if not exists public.company_profile (
  stock_id     varchar(10) primary key references public.company_basic (stock_id) on delete cascade,
  source_year  smallint not null,
  group_name   text,
  products     text,
  position     text,
  competitors  jsonb not null default '[]'::jsonb,
  moat         jsonb not null default '{}'::jsonb,
  sources      jsonb not null default '[]'::jsonb,
  status       varchar(10) not null default 'draft' check (status in ('draft', 'reviewed')),
  generated_at timestamptz not null default now(),
  constraint moat_has_keys check (
    moat = '{}'::jsonb or moat ?& array['intangible', 'switching', 'network', 'cost', 'scale', 'summary']
  ),
  constraint competitors_is_array check (jsonb_typeof(competitors) = 'array')
);

-- 4. 使用者按「申請建立」時寫入的佇列
create table if not exists public.profile_requests (
  stock_id           varchar(10) primary key references public.company_basic (stock_id) on delete cascade,
  request_count      integer not null default 1,
  first_requested_at timestamptz not null default now(),
  last_requested_at  timestamptz not null default now(),
  status             varchar(10) not null default 'pending' check (status in ('pending', 'done', 'failed'))
);

-- 5. 權限:全部啟用資料列權限。登入者可讀公司資料;寫入一律不開放(同步程式用 service role、手動匯入用下面的函式)。
--    申請佇列只有幹部讀得到,使用者只能透過 request_profile() 申請。
alter table public.company_basic enable row level security;
alter table public.company_subsidiaries enable row level security;
alter table public.company_profile enable row level security;
alter table public.profile_requests enable row level security;

drop policy if exists company_basic_read on public.company_basic;
create policy company_basic_read on public.company_basic for select to authenticated using (true);
drop policy if exists company_subsidiaries_read on public.company_subsidiaries;
create policy company_subsidiaries_read on public.company_subsidiaries for select to authenticated using (true);
drop policy if exists company_profile_read on public.company_profile;
create policy company_profile_read on public.company_profile for select to authenticated using (true);
drop policy if exists profile_requests_admin_read on public.profile_requests;
create policy profile_requests_admin_read on public.profile_requests for select to authenticated using (public.is_admin());

-- 6. 申請建立:重複申請只加次數
create or replace function public.request_profile(p_stock_id text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception '請先登入'; end if;
  if not exists (select 1 from company_basic where stock_id = p_stock_id) then raise exception '找不到這家公司'; end if;
  insert into profile_requests (stock_id) values (p_stock_id)
  on conflict (stock_id) do update
    set request_count = profile_requests.request_count + 1,
        last_requested_at = now(),
        status = case when profile_requests.status = 'done' then 'done' else 'pending' end;
end;
$$;
revoke all on function public.request_profile(text) from public, anon;
grant execute on function public.request_profile(text) to authenticated;

-- 7. 手動匯入(在 Supabase 的 SQL 編輯器執行,把 Prompt 產生的 JSON 貼進去;網站使用者不能呼叫)
--    select import_company_profile('{ ...Prompt B 的 JSON... }'::jsonb);
--    select import_subsidiaries('2330', 2025, '[ ...Prompt A 的 JSON 陣列... ]'::jsonb);
create or replace function public.import_company_profile(p jsonb)
returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into company_profile (stock_id, source_year, group_name, products, position, competitors, moat, sources, status, generated_at)
  values (
    p ->> 'stock_id', (p ->> 'source_year')::smallint, p ->> 'group_name', p ->> 'products', p ->> 'position',
    coalesce(p -> 'competitors', '[]'::jsonb), coalesce(p -> 'moat', '{}'::jsonb), coalesce(p -> 'sources', '[]'::jsonb), 'draft', now()
  )
  on conflict (stock_id) do update set
    source_year = excluded.source_year, group_name = excluded.group_name, products = excluded.products, position = excluded.position,
    competitors = excluded.competitors, moat = excluded.moat, sources = excluded.sources, status = 'draft', generated_at = now();
  update profile_requests set status = 'done' where stock_id = p ->> 'stock_id';
end;
$$;
revoke all on function public.import_company_profile(jsonb) from public, anon, authenticated;

create or replace function public.import_subsidiaries(p_parent text, p_year smallint, p jsonb)
returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  delete from company_subsidiaries where parent_id = p_parent and source_year = p_year;
  insert into company_subsidiaries (parent_id, sub_name, sub_stock_id, stake, consolidated, business, source, source_year)
  select p_parent, x.sub_name, x.sub_stock_id, x.stake, x.consolidated, x.business, coalesce(x.source, p_year || ' 年度合併財報附註'), p_year
  from jsonb_to_recordset(p) as x(sub_name text, sub_stock_id text, stake numeric, consolidated boolean, business text, source text);
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.import_subsidiaries(text, smallint, jsonb) from public, anon, authenticated;
