-- 【編號 33】使用情況紀錄（管理員看維持率用）
-- (這一段 SQL 的用途與執行狀態見 supabase/SQL索引.md)
-- 每位會員每天第一次打開網站時，記一筆「這個人今天來過」（一人一天最多一筆，不記錄看了什麼）。
-- 管理員只能看到整體數字（每天幾人、各週註冊的人之後還有多少比例回來），看不到是誰。

create table if not exists public.user_active_days (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  primary key (user_id, day)
);
-- 開啟 RLS 但不給任何政策：沒有人能直接讀寫這張表，只能透過下面兩個函式
alter table public.user_active_days enable row level security;

-- 會員呼叫：記錄「我今天來過」（台北時間）
create or replace function public.touch_active() returns void language sql volatile security definer set search_path = public as $$
  insert into public.user_active_days (user_id, day)
  select auth.uid(), (now() at time zone 'Asia/Taipei')::date
  where auth.uid() is not null
  on conflict do nothing
$$;
revoke all on function public.touch_active() from public, anon;
grant execute on function public.touch_active() to authenticated;

-- 管理員呼叫：只回傳整體數字，不回傳任何人的名字或 id
create or replace function public.usage_stats() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  today date := (now() at time zone 'Asia/Taipei')::date;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') then
    return null;
  end if;
  return jsonb_build_object(
    'today', today,
    'members', (select count(*) from public.profiles),
    -- 近 60 天每天有幾個人來
    'daily', (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'n', n) order by day), '[]'::jsonb)
              from (select day, count(*) as n from public.user_active_days where day > today - 60 group by day) d),
    -- 近 7 天、近 30 天至少來過一次的人數
    'active7', (select count(distinct user_id) from public.user_active_days where day > today - 7),
    'active30', (select count(distinct user_id) from public.user_active_days where day > today - 30),
    -- 依「註冊的那一週」分組：每組幾人、之後第幾週有幾人回來（第 0 週＝註冊那週）
    'cohorts', (select coalesce(jsonb_agg(jsonb_build_object('week', wk, 'size', size, 'back', back) order by wk), '[]'::jsonb) from (
      select m.wk, count(*) as size,
        (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by k), '[]'::jsonb) from (
          select (a.day - m2.wk) / 7 as k, count(distinct a.user_id) as n
          from public.user_active_days a
          join (select id, date_trunc('week', created_at at time zone 'Asia/Taipei')::date as wk from public.profiles) m2 on m2.id = a.user_id
          where m2.wk = m.wk and a.day >= m2.wk
          group by 1) x) as back
      from (select id, date_trunc('week', created_at at time zone 'Asia/Taipei')::date as wk from public.profiles) m
      group by m.wk) c)
  );
end $$;
revoke all on function public.usage_stats() from public, anon;
grant execute on function public.usage_stats() to authenticated;

-- 補登過去已知的資料：註冊那天、最後一次輸入密碼登入那天，都算「有來」
insert into public.user_active_days (user_id, day)
select p.id, (p.created_at at time zone 'Asia/Taipei')::date from public.profiles p
on conflict do nothing;
insert into public.user_active_days (user_id, day)
select u.id, (u.last_sign_in_at at time zone 'Asia/Taipei')::date
from auth.users u join public.profiles p on p.id = u.id
where u.last_sign_in_at is not null
on conflict do nothing;
