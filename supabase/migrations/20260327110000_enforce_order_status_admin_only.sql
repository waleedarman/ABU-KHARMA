-- Customers must not self-mark orders delivered (would unlock loyalty stamps).
create or replace function public.enforce_order_status_update()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if not public.is_admin() then
    if NEW.status is distinct from OLD.status then
      raise exception 'customers cannot change order status';
    end if;
    if NEW.total_cents is distinct from OLD.total_cents
       or NEW.subtotal_cents is distinct from OLD.subtotal_cents
       or NEW.discount_cents is distinct from OLD.discount_cents
       or NEW.shipping_cents is distinct from OLD.shipping_cents then
      raise exception 'customers cannot change order money fields';
    end if;
  end if;
  return NEW;
end;
$$;

drop trigger if exists trg_enforce_order_status_update on public.orders;
create trigger trg_enforce_order_status_update
  before update on public.orders
  for each row
  execute function public.enforce_order_status_update();

-- loyalty_credit_delivery: only admin (delivery is an admin action)
create or replace function public.loyalty_credit_delivery(p_order_id text)
returns public.loyalty_accounts
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  uid uuid := auth.uid();
  ord public.orders;
  row public.loyalty_accounts;
  bottles int;
  next_stamps int;
  cfg_discount int := 5;
  cfg_bottle int := 8;
  cfg_min numeric := 7.9;
  already boolean;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if not public.is_admin() then raise exception 'admin required'; end if;

  select * into ord from public.orders where id = p_order_id;
  if not found then raise exception 'order not found'; end if;
  if ord.status is distinct from 'zugestellt' then raise exception 'order not delivered'; end if;
  if coalesce((ord.rewards->>'loyaltyReward')::boolean, false)
     or coalesce((ord.rewards->>'isFreeBottle')::boolean, false) then
    raise exception 'reward order';
  end if;
  if (ord.total_cents::numeric / 100.0) < cfg_min then
    raise exception 'below minimum';
  end if;

  select * into row from public.loyalty_accounts where user_id = ord.user_id;
  if not found then
    insert into public.loyalty_accounts (
      user_id, stamps, cycle, stamped_order_ids,
      discount_unlocked, discount_redeemed, free_bottle_available, free_bottle_reserved, updated_at
    ) values (ord.user_id, 0, 1, '{}', false, false, false, false, now())
    returning * into row;
  end if;

  already := p_order_id = any(coalesce(row.stamped_order_ids, '{}'));
  if already then return row; end if;

  bottles := greatest(1, coalesce((ord.rewards->>'bottleCount')::int, 1));
  next_stamps := row.stamps + bottles;

  update public.loyalty_accounts
  set
    stamps = least(next_stamps, cfg_bottle),
    stamped_order_ids = array_append(coalesce(stamped_order_ids, '{}'), p_order_id),
    discount_unlocked = discount_unlocked or (next_stamps >= cfg_discount),
    free_bottle_available = free_bottle_available or (next_stamps >= cfg_bottle),
    updated_at = now()
  where user_id = row.user_id
  returning * into row;

  return row;
end;
$$;

revoke all on function public.loyalty_credit_delivery(text) from public, anon;
grant execute on function public.loyalty_credit_delivery(text) to authenticated, service_role;

-- Trigger helper must not be callable via PostgREST RPC.
revoke all on function public.enforce_order_status_update() from public, anon, authenticated;
