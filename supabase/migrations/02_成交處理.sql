-- 【編號 02】成交處理(舊的模擬交易用,現在不使用)
-- (這一段 SQL 的用途與執行狀態見 supabase/SQL索引.md)
-- 成交處理:只有 worker(service role)能呼叫。
-- 在單一交易內鎖定帳戶,重新檢查現金/持股,再更新現金、持股、委託,避免重複成交或超賣。

create function public.fill_order(
  p_order uuid, p_fill_price numeric, p_fee numeric, p_tax numeric
) returns text
language plpgsql security definer set search_path = public as $$
declare
  o orders%rowtype;
  acc accounts%rowtype;
  pos positions%rowtype;
  v_gross numeric;
  v_pnl numeric;
  v_new_qty bigint;
begin
  select * into o from orders where id = p_order and status = 'pending' for update;
  if not found then return 'skip'; end if;

  select * into acc from accounts where id = o.account_id for update;
  v_gross := round(p_fill_price * o.quantity, 2);

  if o.side = 'buy' then
    if acc.cash < v_gross + p_fee then
      update orders set status = 'rejected', reject_reason = '成交時現金不足' where id = o.id;
      return 'rejected';
    end if;
    update accounts set cash = cash - (v_gross + p_fee) where id = acc.id;

    select * into pos from positions where account_id = acc.id and code = o.code for update;
    if found then
      update positions
        set quantity = pos.quantity + o.quantity,
            avg_cost = (pos.quantity * pos.avg_cost + v_gross + p_fee) / (pos.quantity + o.quantity)
        where account_id = acc.id and code = o.code;
    else
      insert into positions (account_id, code, quantity, avg_cost)
      values (acc.id, o.code, o.quantity, (v_gross + p_fee) / o.quantity);
    end if;
  else
    select * into pos from positions where account_id = acc.id and code = o.code for update;
    if not found or pos.quantity < o.quantity then
      update orders set status = 'rejected', reject_reason = '成交時持股不足' where id = o.id;
      return 'rejected';
    end if;
    update accounts set cash = cash + (v_gross - p_fee - p_tax) where id = acc.id;

    v_new_qty := pos.quantity - o.quantity;
    v_pnl := (v_gross - p_fee - p_tax) - pos.avg_cost * o.quantity;
    if v_new_qty = 0 then
      delete from positions where account_id = acc.id and code = o.code;
      -- 平倉:建立待檢討紀錄(realized_pnl 為最後一筆賣出的損益)
      insert into trade_reviews (account_id, code, realized_pnl) values (acc.id, o.code, round(v_pnl, 2));
    else
      update positions set quantity = v_new_qty where account_id = acc.id and code = o.code;
    end if;
  end if;

  update orders
    set status = 'filled', filled_at = now(), fill_price = p_fill_price, fee = p_fee, tax = p_tax
    where id = o.id;
  return 'filled';
end;
$$;

revoke all on function public.fill_order(uuid, numeric, numeric, numeric) from public, anon, authenticated;
grant execute on function public.fill_order(uuid, numeric, numeric, numeric) to service_role;
