-- 【編號 04】註冊邀請碼
-- (這一段 SQL 的用途與執行狀態見 supabase/SQL索引.md)
-- 註冊邀請碼:只有輸入正確邀請碼的人才能建立帳號。
-- 邀請碼存在 app_settings(沒有任何 policy,一般使用者讀不到,只有資料庫函式與 service role 能讀)。

create table if not exists public.app_settings (
  key text primary key,
  value text not null
);
alter table public.app_settings enable row level security;

-- 實際的邀請碼不放在程式碼裡(用 SQL Editor 執行:update public.app_settings set value = '你的邀請碼' where key = 'invite_code';)。
-- 這裡只放佔位值,而且重複執行不會覆蓋已經設定好的邀請碼。
insert into public.app_settings (key, value) values ('invite_code', 'CHANGE-ME')
on conflict (key) do nothing;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_code text;
begin
  select value into v_code from app_settings where key = 'invite_code';
  if v_code is not null and v_code <> ''
     and coalesce(new.raw_user_meta_data->>'invite_code', '') <> v_code then
    raise exception '邀請碼不正確';
  end if;

  insert into profiles (id, display_name, student_id)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'display_name', ''), split_part(new.email, '@', 1)),
    new.raw_user_meta_data->>'student_id'
  );
  return new;
end;
$$;
