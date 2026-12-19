-- Guest checkout failed: reserve_inventory required auth.uid(), and
-- create_b2c_guest_order wrote to missing order_status_events.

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
  actor uuid := auth.uid();
begin
  -- Allow null actor for SECURITY DEFINER guest checkout paths.
  -- Direct anon execute remains revoked.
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
    values (pid, sid, -qty, 'order_reserve', 'order', p_ref_id, actor, loc);
  end loop;

  return true;
end;
$function$;

create or replace function public.create_b2c_guest_order(
  p_items jsonb,
  p_shipping_address jsonb,
  p_delivery_option text default 'standard',
  p_discount_cents integer default 0,
  p_idempotency_key text default null,
  p_notes text default '',
  p_guest_email text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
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
  guest_email text := lower(trim(coalesce(p_guest_email, p_shipping_address->>'email', '')));
  addr jsonb;
begin
  if guest_email is null or position('@' in guest_email) = 0 then
    raise exception 'guest email required';
  end if;

  if auth.uid() is not null then
    raise exception 'use authenticated checkout';
  end if;

  if p_idempotency_key is not null and length(trim(p_idempotency_key)) > 0 then
    select id into existing_id
    from public.orders
    where user_id is null
      and idempotency_key = p_idempotency_key
      and lower(coalesce(shipping_address->>'email', '')) = guest_email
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

    if coalesce((item->>'loyalty_reward')::boolean, false) then
      raise exception 'loyalty rewards require login';
    end if;

    select ps.price_cents, ps.label, p.name
      into unit_cents, size_label, product_name
    from public.product_sizes ps
    join public.products p on p.id = ps.product_id
    where ps.product_id = pid and ps.size_id = sid
    limit 1;

    if unit_cents is null then
      raise exception 'unknown product/size % / %', pid, sid;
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
      'loyalty_reward', false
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

  total := greatest(0, subtotal - discount) + shipping;
  order_id := 'ORD-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
  reserve_ref := 'reserve-' || order_id;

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

  addr := coalesce(p_shipping_address, '{}'::jsonb) || jsonb_build_object('email', guest_email, 'isGuest', true);
  rewards_out := jsonb_build_object(
    'idempotencyKey', p_idempotency_key,
    'pricedBy', 'create_b2c_guest_order',
    'fulfillment', fulfillment,
    'stockLocation', 'de',
    'isGuest', true,
    'guestEmail', guest_email,
    'referralEligible', false
  );
  if stock_ok then
    rewards_out := rewards_out || jsonb_build_object('inventoryReserveRefId', reserve_ref);
  else
    rewards_out := rewards_out || jsonb_build_object('preorder', true);
  end if;

  -- idempotency_key is GENERATED ALWAYS from rewards->>'idempotencyKey'
  insert into public.orders (
    id, user_id, status,
    subtotal_cents, shipping_cents, discount_cents, total_cents,
    delivery_option, shipping_address, rewards, notes,
    logistics_partner_id, logistics_meta
  ) values (
    order_id, null, 'eingegangen',
    subtotal, shipping, discount, total,
    coalesce(p_delivery_option, 'standard'),
    addr,
    rewards_out,
    coalesce(p_notes, ''),
    partner,
    case when partner is not null then jsonb_build_object(
      'assignedAt', to_jsonb(now()),
      'assignedBy', 'auto-b2c-de-guest',
      'lane', 'b2c',
      'fulfillment', 'de_local'
    ) else '{}'::jsonb end
  );

  insert into public.order_items (
    order_id, product_id, size_id, product_name, size_label, unit_price_cents, qty, line_total_cents
  )
  select
    order_id,
    x->>'product_id',
    x->>'size_id',
    x->>'product_name',
    x->>'size_label',
    (x->>'unit_price_cents')::int,
    (x->>'qty')::int,
    (x->>'line_total_cents')::int
  from jsonb_array_elements(priced_items) as t(x);

  insert into public.order_status_history (order_id, status, note, created_by)
  values (order_id, 'eingegangen', 'created via create_b2c_guest_order', null);

  return jsonb_build_object(
    'ok', true,
    'order_id', order_id,
    'fulfillment', fulfillment,
    'auto_assigned', stock_ok,
    'is_guest', true,
    'subtotal_cents', subtotal,
    'shipping_cents', shipping,
    'discount_cents', discount,
    'total_cents', total
  );
end;
$function$;

revoke all on function public.reserve_inventory(jsonb, text, text) from public, anon;
grant execute on function public.reserve_inventory(jsonb, text, text) to authenticated;

revoke all on function public.create_b2c_guest_order(jsonb, jsonb, text, int, text, text, text) from public;
grant execute on function public.create_b2c_guest_order(jsonb, jsonb, text, int, text, text, text) to anon, authenticated;
