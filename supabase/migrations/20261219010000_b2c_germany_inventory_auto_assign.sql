-- B2C Germany local stock + auto-assign logistics; Palestine stock remains for B2B.

-- 1) Location column on inventory
alter table public.inventory
  add column if not exists location text not null default 'ps';

update public.inventory set location = 'ps' where location is null or location = '';

alter table public.inventory drop constraint if exists inventory_location_check;
alter table public.inventory
  add constraint inventory_location_check check (location in ('de', 'ps'));

alter table public.inventory drop constraint if exists inventory_pkey;
alter table public.inventory
  add primary key (product_id, size_id, location);

-- Seed Germany rows from current Palestine quantities (idempotent)
insert into public.inventory (product_id, size_id, quantity, location, updated_at)
select product_id, size_id, quantity, 'de', now()
from public.inventory
where location = 'ps'
on conflict (product_id, size_id, location) do nothing;

-- 2) Movements location
alter table public.inventory_movements
  add column if not exists location text not null default 'ps';

alter table public.inventory_movements drop constraint if exists inventory_movements_location_check;
alter table public.inventory_movements
  add constraint inventory_movements_location_check check (location in ('de', 'ps'));

-- 3) reserve_inventory (location-aware; default ps for B2B compat)
drop function if exists public.reserve_inventory(jsonb, text);
drop function if exists public.reserve_inventory(jsonb, text, text);
create or replace function public.reserve_inventory(
  p_items jsonb,
  p_ref_id text,
  p_location text default 'ps'
)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  item jsonb;
  pid text;
  sid text;
  qty int;
  available int;
  loc text := lower(coalesce(nullif(trim(p_location), ''), 'ps'));
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated';
  end if;
  if loc not in ('de', 'ps') then
    raise exception 'invalid location';
  end if;

  for item in select * from jsonb_array_elements(p_items)
  loop
    pid := item->>'product_id';
    sid := item->>'size_id';
    qty := greatest(0, coalesce((item->>'qty')::int, 0));
    if qty <= 0 then
      continue;
    end if;

    select quantity into available
    from public.inventory
    where product_id = pid and size_id = sid and location = loc
    for update;

    if available is null or available < qty then
      raise exception 'insufficient stock for % / % @ %', pid, sid, loc;
    end if;

    update public.inventory
    set quantity = quantity - qty, updated_at = now()
    where product_id = pid and size_id = sid and location = loc;

    insert into public.inventory_movements (product_id, size_id, delta, reason, ref_type, ref_id, created_by, location)
    values (pid, sid, -qty, 'order_reserve', 'order', p_ref_id, auth.uid(), loc);
  end loop;

  return true;
end;
$function$;

-- 4) release_inventory
drop function if exists public.release_inventory(jsonb, text);
drop function if exists public.release_inventory(jsonb, text, text);
create or replace function public.release_inventory(
  p_items jsonb,
  p_ref_id text default null,
  p_location text default 'ps'
)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  item jsonb;
  pid text;
  sid text;
  qty int;
  reserved_net int;
  uid uuid := auth.uid();
  ref text := coalesce(nullif(p_ref_id, ''), 'release');
  loc text := lower(coalesce(nullif(trim(p_location), ''), 'ps'));
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;
  if loc not in ('de', 'ps') then
    raise exception 'invalid location';
  end if;

  for item in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb))
  loop
    pid := item->>'product_id';
    sid := item->>'size_id';
    qty := greatest(0, coalesce((item->>'qty')::int, 0));
    if qty <= 0 or pid is null or sid is null then
      continue;
    end if;

    if not public.is_admin() then
      select coalesce(-sum(delta), 0)::int into reserved_net
      from public.inventory_movements
      where product_id = pid
        and size_id = sid
        and location = loc
        and created_by = uid
        and ref_id = ref
        and reason in ('order_reserve', 'order_release');

      if reserved_net < qty then
        raise exception 'release exceeds reserved stock for % / %', pid, sid;
      end if;
    end if;

    update public.inventory
    set quantity = quantity + qty, updated_at = now()
    where product_id = pid and size_id = sid and location = loc;

    if not found then
      insert into public.inventory (product_id, size_id, quantity, location)
      values (pid, sid, qty, loc)
      on conflict (product_id, size_id, location)
      do update set quantity = public.inventory.quantity + excluded.quantity, updated_at = now();
    end if;

    insert into public.inventory_movements (product_id, size_id, delta, reason, ref_type, ref_id, created_by, location)
    values (pid, sid, qty, 'order_release', 'order', ref, uid, loc);
  end loop;

  return true;
end;
$function$;

-- 5) admin_add_inventory
drop function if exists public.admin_add_inventory(jsonb);
drop function if exists public.admin_add_inventory(jsonb, text);
drop function if exists public.admin_add_inventory(jsonb, text, text);
create or replace function public.admin_add_inventory(
  p_items jsonb,
  p_ref_id text default null,
  p_location text default 'ps'
)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  item jsonb;
  pid text;
  sid text;
  qty int;
  loc text := lower(coalesce(nullif(trim(p_location), ''), 'ps'));
begin
  if not public.is_admin() then
    raise exception 'admin required';
  end if;
  if loc not in ('de', 'ps') then
    raise exception 'invalid location';
  end if;

  for item in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb))
  loop
    pid := item->>'product_id';
    sid := item->>'size_id';
    qty := greatest(0, coalesce((item->>'qty')::int, 0));
    if qty <= 0 or pid is null or sid is null then
      continue;
    end if;

    update public.inventory
    set quantity = quantity + qty, updated_at = now()
    where product_id = pid and size_id = sid and location = loc;

    if not found then
      insert into public.inventory (product_id, size_id, quantity, location)
      values (pid, sid, qty, loc)
      on conflict (product_id, size_id, location)
      do update set quantity = public.inventory.quantity + excluded.quantity, updated_at = now();
    end if;

    insert into public.inventory_movements (product_id, size_id, delta, reason, ref_type, ref_id, created_by, location)
    values (pid, sid, qty, 'admin_restock', 'admin', coalesce(p_ref_id, 'restock'), auth.uid(), loc);
  end loop;

  return true;
end;
$function$;

-- 6) create_b2c_demo_order — DE stock + auto-assign; preorder when DE empty
create or replace function public.create_b2c_demo_order(
  p_items jsonb,
  p_shipping_address jsonb,
  p_delivery_option text default 'standard',
  p_discount_cents integer default 0,
  p_idempotency_key text default null,
  p_notes text default '',
  p_rewards jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  uid uuid := auth.uid();
  item jsonb;
  pid text;
  sid text;
  qty int;
  unit_cents int;
  line_cents int;
  subtotal int := 0;
  shipping int := 0;
  discount int := greatest(0, coalesce(p_discount_cents, 0));
  total int := 0;
  order_id text;
  reserve_ref text;
  existing_id text;
  size_label text;
  product_name text;
  priced_items jsonb := '[]'::jsonb;
  reserve_payload jsonb := '[]'::jsonb;
  stock_ok boolean := false;
  partner uuid;
  fulfillment text := 'preorder';
  rewards_out jsonb;
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;

  if p_idempotency_key is not null and length(trim(p_idempotency_key)) > 0 then
    select id into existing_id
    from public.orders
    where user_id = uid and idempotency_key = p_idempotency_key
    limit 1;
    if existing_id is not null then
      return jsonb_build_object('ok', true, 'duplicate', true, 'order_id', existing_id);
    end if;
  end if;

  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'empty cart';
  end if;

  for item in select * from jsonb_array_elements(p_items)
  loop
    pid := item->>'product_id';
    sid := coalesce(nullif(item->>'size_id', ''), '250');
    qty := greatest(1, coalesce((item->>'qty')::int, 1));

    select ps.price_cents, ps.label, p.name
      into unit_cents, size_label, product_name
    from public.product_sizes ps
    join public.products p on p.id = ps.product_id
    where ps.product_id = pid and ps.size_id = sid
    limit 1;

    if unit_cents is null then
      raise exception 'unknown product/size % / %', pid, sid;
    end if;

    if coalesce((item->>'loyalty_reward')::boolean, false) then
      unit_cents := 0;
    end if;

    line_cents := unit_cents * qty;
    subtotal := subtotal + line_cents;
    priced_items := priced_items || jsonb_build_array(jsonb_build_object(
      'product_id', pid,
      'size_id', sid,
      'qty', qty,
      'unit_price_cents', unit_cents,
      'line_total_cents', line_cents,
      'product_name', coalesce(product_name, ''),
      'size_label', coalesce(size_label, sid),
      'loyalty_reward', coalesce((item->>'loyalty_reward')::boolean, false)
    ));
    reserve_payload := reserve_payload || jsonb_build_array(jsonb_build_object(
      'product_id', pid,
      'size_id', sid,
      'qty', qty
    ));
  end loop;

  if discount > subtotal then
    raise exception 'discount exceeds subtotal';
  end if;

  shipping := case lower(coalesce(p_delivery_option, 'standard'))
    when 'express' then 790
    else 490
  end;

  if coalesce((p_rewards->>'loyaltyReward')::boolean, false)
     or coalesce((p_rewards->>'isFreeBottle')::boolean, false) then
    shipping := 0;
  end if;

  total := greatest(0, subtotal - discount) + shipping;
  order_id := 'ORD-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
  reserve_ref := coalesce(nullif(p_rewards->>'inventoryReserveRefId', ''), 'reserve-' || order_id);

  begin
    perform public.reserve_inventory(reserve_payload, reserve_ref, 'de');
    stock_ok := true;
  exception when others then
    if position('insufficient stock' in SQLERRM) > 0 then
      stock_ok := false;
    else
      raise;
    end if;
  end;

  if stock_ok then
    fulfillment := 'de_local';
    select id into partner
    from public.profiles
    where account_type = 'logistics'
    order by created_at nulls last
    limit 1;
  else
    fulfillment := 'preorder';
    partner := null;
    reserve_ref := null;
  end if;

  rewards_out := coalesce(p_rewards, '{}'::jsonb) || jsonb_build_object(
    'idempotencyKey', p_idempotency_key,
    'pricedBy', 'create_b2c_demo_order',
    'fulfillment', fulfillment,
    'stockLocation', 'de'
  );
  if stock_ok then
    rewards_out := rewards_out || jsonb_build_object('inventoryReserveRefId', reserve_ref);
  else
    rewards_out := rewards_out || jsonb_build_object('preorder', true);
  end if;

  insert into public.orders (
    id, user_id, status,
    subtotal_cents, shipping_cents, discount_cents, total_cents,
    delivery_option, shipping_address, rewards, notes,
    logistics_partner_id, logistics_meta
  ) values (
    order_id, uid, 'eingegangen',
    subtotal, shipping, discount, total,
    coalesce(p_delivery_option, 'standard'),
    coalesce(p_shipping_address, '{}'::jsonb),
    rewards_out,
    coalesce(p_notes, ''),
    partner,
    case when partner is not null then jsonb_build_object(
      'assignedAt', to_jsonb(now()),
      'assignedBy', 'auto-b2c-de',
      'lane', 'b2c',
      'fulfillment', 'de_local'
    ) else '{}'::jsonb end
  );

  insert into public.order_items (
    order_id, product_id, size_id, product_name, size_label, unit_price_cents, qty, line_total_cents
  )
  select
    order_id,
    (x->>'product_id'),
    (x->>'size_id'),
    (x->>'product_name'),
    (x->>'size_label'),
    (x->>'unit_price_cents')::int,
    (x->>'qty')::int,
    (x->>'line_total_cents')::int
  from jsonb_array_elements(priced_items) as x;

  insert into public.order_status_history (order_id, status, note, created_by)
  values (
    order_id,
    'eingegangen',
    case when stock_ok then 'created + auto-assigned DE logistics' else 'created as DE preorder (no local stock)' end,
    uid
  );

  return jsonb_build_object(
    'ok', true,
    'duplicate', false,
    'order_id', order_id,
    'subtotal_cents', subtotal,
    'shipping_cents', shipping,
    'discount_cents', discount,
    'total_cents', total,
    'fulfillment', fulfillment,
    'auto_assigned', stock_ok
  );
exception
  when unique_violation then
    select id into existing_id
    from public.orders
    where user_id = uid and idempotency_key = p_idempotency_key
    limit 1;
    return jsonb_build_object('ok', true, 'duplicate', true, 'order_id', existing_id);
end;
$function$;

-- 7) logistics_b2c_transition — new → preparing → delivery → delivered
create or replace function public.logistics_b2c_transition(
  p_order_id text,
  p_action text,
  p_note text default null,
  p_proof text default null
)
returns orders
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  uid uuid := auth.uid();
  ord public.orders;
  next_status text;
  meta jsonb;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if not (public.is_logistics() or public.is_admin()) then raise exception 'forbidden'; end if;

  select * into ord from public.orders where id = p_order_id for update;
  if not found then raise exception 'order not found'; end if;
  if public.is_logistics() and ord.logistics_partner_id is distinct from uid then
    raise exception 'not assigned';
  end if;
  if ord.logistics_partner_id is null then raise exception 'not assigned'; end if;
  if coalesce(ord.rewards->>'fulfillment', 'de_local') = 'preorder' then
    raise exception 'preorder not ready';
  end if;

  if p_action in ('start_preparing', 'confirm_pickup') and ord.status in ('eingegangen', 'bestaetigt') then
    next_status := 'vorbereitung';
  elsif p_action in ('start_delivery', 'confirm_pickup') and ord.status in ('vorbereitung', 'versendet') then
    next_status := 'zustellung';
  elsif p_action = 'confirm_delivery' then
    if ord.status is distinct from 'zustellung' then raise exception 'invalid status'; end if;
    next_status := 'zugestellt';
  elsif p_action = 'report_issue' then
    meta := coalesce(ord.logistics_meta, '{}'::jsonb) || jsonb_build_object(
      'issue', jsonb_build_object(
        'note', coalesce(nullif(trim(p_note), ''), 'issue'),
        'at', to_jsonb(now()),
        'by', to_jsonb(uid),
        'status', 'open'
      )
    );
    update public.orders
    set logistics_meta = meta, updated_at = now()
    where id = p_order_id
    returning * into ord;
    return ord;
  else
    raise exception 'invalid status';
  end if;

  meta := coalesce(ord.logistics_meta, '{}'::jsonb) || jsonb_build_object(
    'lastAction', p_action,
    'lastNote', nullif(trim(coalesce(p_note, '')), ''),
    'proof', case when p_action = 'confirm_delivery' then nullif(trim(coalesce(p_proof, p_note, '')), '') else ord.logistics_meta->>'proof' end,
    'updatedAt', to_jsonb(now())
  );

  update public.orders
  set status = next_status, logistics_meta = meta, updated_at = now()
  where id = p_order_id
  returning * into ord;

  insert into public.order_status_history (order_id, status, note, created_by)
  values (p_order_id, next_status, coalesce(nullif(trim(p_note), ''), p_action), uid);

  if next_status = 'zugestellt' then
    begin
      perform public.loyalty_credit_delivery(p_order_id);
    exception when others then
      null;
    end;
  end if;

  return ord;
end;
$function$;

-- 8) Cancel B2C with inventory release (eligible only)
create or replace function public.cancel_b2c_order(p_order_id text, p_note text default null)
returns orders
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  uid uuid := auth.uid();
  ord public.orders;
  release_payload jsonb := '[]'::jsonb;
  ref text;
  loc text := 'de';
begin
  if uid is null then raise exception 'not authenticated'; end if;

  select * into ord from public.orders where id = p_order_id for update;
  if not found then raise exception 'order not found'; end if;

  if not (public.is_admin() or ord.user_id = uid) then
    raise exception 'forbidden';
  end if;

  if ord.status in ('zugestellt', 'storniert', 'retoure') then
    raise exception 'invalid status';
  end if;

  ref := nullif(ord.rewards->>'inventoryReserveRefId', '');
  loc := coalesce(nullif(ord.rewards->>'stockLocation', ''), 'de');

  if ref is not null and coalesce(ord.rewards->>'fulfillment', '') = 'de_local' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'product_id', product_id,
      'size_id', size_id,
      'qty', qty
    )), '[]'::jsonb)
    into release_payload
    from public.order_items
    where order_id = p_order_id;

    if jsonb_array_length(release_payload) > 0 then
      perform public.release_inventory(release_payload, ref, loc);
    end if;
  end if;

  update public.orders
  set
    status = 'storniert',
    logistics_meta = coalesce(logistics_meta, '{}'::jsonb) || jsonb_build_object(
      'cancelledAt', to_jsonb(now()),
      'cancelledBy', to_jsonb(uid),
      'cancelNote', nullif(trim(coalesce(p_note, '')), '')
    ),
    updated_at = now()
  where id = p_order_id
  returning * into ord;

  insert into public.order_status_history (order_id, status, note, created_by)
  values (p_order_id, 'storniert', coalesce(nullif(trim(p_note), ''), 'cancelled'), uid);

  return ord;
end;
$function$;

revoke all on function public.cancel_b2c_order(text, text) from public, anon;
grant execute on function public.cancel_b2c_order(text, text) to authenticated;

revoke all on function public.reserve_inventory(jsonb, text, text) from public, anon;
grant execute on function public.reserve_inventory(jsonb, text, text) to authenticated;

revoke all on function public.release_inventory(jsonb, text, text) from public, anon;
grant execute on function public.release_inventory(jsonb, text, text) to authenticated;

revoke all on function public.admin_add_inventory(jsonb, text, text) from public, anon;
grant execute on function public.admin_add_inventory(jsonb, text, text) to authenticated;
