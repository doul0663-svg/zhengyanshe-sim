-- 【編號 03】交易理由改選填(舊的模擬交易用,現在不使用)
-- (這一段 SQL 的用途與執行狀態見 supabase/SQL索引.md)
-- 交易理由改為選填,並可在送出委託後再補寫或修改。

alter table public.orders drop constraint if exists orders_reason_check;
alter table public.orders alter column reason drop not null;
alter table public.orders add constraint orders_reason_length check (reason is null or char_length(reason) <= 2000);

-- 重建 place_order:不再檢查理由長度
drop function if exists public.place_order(uuid, text, text, text, bigint, numeric, text, text[]);

create function public.place_order(
  p_account uuid, p_code text, p_side text, p_type text,
  p_quantity bigint, p_limit_price numeric,
  p_reason text default null, p_tags text[] default '{}'
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_cash numeric;
  v_est numeric;
  v_need numeric;
  v_reserved numeric;
  v_held bigint;
  v_pending_sell bigint;
  v_id uuid;
  v_quote quotes_live%rowtype;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not owns_account(p_account) then raise exception '無權操作此帳戶'; end if;
  if not exists (select 1 from profiles where id = auth.uid() and is_active) then
    raise exception '帳號已停用';
  end if;
  if not exists (
    select 1 from accounts a join seasons s on s.id = a.season_id
    where a.id = p_account and s.is_active
      and (now() at time zone 'Asia/Taipei')::date between s.start_date and s.end_date
  ) then raise exception '此賽季未進行中'; end if;
  if not exists (select 1 from stocks where code = p_code and is_active) then
    raise exception '此股票不在可交易範圍';
  end if;
  if p_side not in ('buy', 'sell') or p_type not in ('market', 'limit') then
    raise exception '委託參數錯誤';
  end if;
  if p_quantity is null or p_quantity < 1 then raise exception '數量至少 1 股'; end if;
  if p_type = 'limit' and (p_limit_price is null or p_limit_price <= 0) then
    raise exception '限價單需填限價';
  end if;
  if v_reason is not null and char_length(v_reason) > 2000 then
    raise exception '交易理由最多 2000 字';
  end if;

  select * into v_quote from quotes_live where code = p_code;

  if p_side = 'buy' then
    select cash into v_cash from accounts where id = p_account for update;
    v_est := coalesce(p_limit_price, v_quote.price, v_quote.ask_prices[1]);
    if v_est is null then raise exception '目前沒有報價,無法下市價單'; end if;
    v_need := v_est * p_quantity * 1.001425;  -- 含手續費的保守估計
    select coalesce(sum(coalesce(o.limit_price, v_est) * o.quantity * 1.001425), 0)
      into v_reserved from orders o
      where o.account_id = p_account and o.side = 'buy' and o.status = 'pending';
    if v_cash - v_reserved < v_need then raise exception '現金不足(含未成交買單預留)'; end if;
  else
    select coalesce(quantity, 0) into v_held from positions where account_id = p_account and code = p_code;
    select coalesce(sum(quantity), 0) into v_pending_sell from orders
      where account_id = p_account and code = p_code and side = 'sell' and status = 'pending';
    if coalesce(v_held, 0) - v_pending_sell < p_quantity then raise exception '持股不足(不可放空)'; end if;
  end if;

  insert into orders (account_id, code, side, type, limit_price, quantity, reason, tags)
  values (p_account, p_code, p_side, p_type, p_limit_price, p_quantity, v_reason, coalesce(p_tags, '{}'))
  returning id into v_id;
  return v_id;
end;
$$;

-- 事後補寫或修改交易理由(只能改自己的委託,任何狀態皆可)
create function public.update_order_reason(
  p_order uuid, p_reason text, p_tags text[] default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if v_reason is not null and char_length(v_reason) > 2000 then
    raise exception '交易理由最多 2000 字';
  end if;
  update orders
    set reason = v_reason, tags = coalesce(p_tags, tags)
    where id = p_order and owns_account(account_id);
  if not found then raise exception '找不到這筆委託'; end if;
end;
$$;

revoke all on function public.place_order(uuid, text, text, text, bigint, numeric, text, text[]) from public, anon;
revoke all on function public.update_order_reason(uuid, text, text[]) from public, anon;
grant execute on function public.place_order(uuid, text, text, text, bigint, numeric, text, text[]) to authenticated;
grant execute on function public.update_order_reason(uuid, text, text[]) to authenticated;
