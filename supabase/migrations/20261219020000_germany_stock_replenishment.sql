-- Internal PS → DE stock replenishment shipments (not sales).

create table if not exists public.stock_transfers (
  id text primary key,
  status text not null default 'ready_for_pickup'
    check (status in ('ready_for_pickup', 'in_transit', 'arrived', 'cancelled')),
  origin_location text not null default 'ps' check (origin_location = 'ps'),
  destination_location text not null default 'de' check (destination_location = 'de'),
  logistics_partner_id uuid references public.profiles(id),
  expected_arrival date,
  items jsonb not null default '[]'::jsonb,
  notes text default '',
  reserve_ref text,
  de_credited_at timestamptz,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  meta jsonb not null default '{}'::jsonb
);

create index if not exists stock_transfers_partner_idx
  on public.stock_transfers (logistics_partner_id, status);

create index if not exists stock_transfers_status_idx
  on public.stock_transfers (status, created_at desc);

alter table public.stock_transfers enable row level security;

drop policy if exists stock_transfers_admin_all on public.stock_transfers;
create policy stock_transfers_admin_all
  on public.stock_transfers for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists stock_transfers_logistics_select on public.stock_transfers;
create policy stock_transfers_logistics_select
  on public.stock_transfers for select to authenticated
  using (
    public.is_logistics()
    and logistics_partner_id = auth.uid()
    and status in ('ready_for_pickup', 'in_transit', 'arrived')
  );

create or replace function public.admin_create_stock_transfer(
  p_items jsonb,
  p_partner_id uuid default null,
  p_expected_arrival date default null,
  p_notes text default null
)
returns public.stock_transfers
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  uid uuid := auth.uid();
  partner uuid;
  transfer_id text;
  reserve_ref text;
  item jsonb;
  pid text;
  sid text;
  qty int;
  normalized jsonb := '[]'::jsonb;
  row public.stock_transfers;
begin
  if not public.is_admin() then raise exception 'admin required'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'empty items';
  end if;

  for item in select * from jsonb_array_elements(p_items)
  loop
    pid := item->>'product_id';
    sid := coalesce(nullif(item->>'size_id', ''), '250');
    qty := greatest(0, coalesce((item->>'qty')::int, 0));
    if qty <= 0 or pid is null then
      continue;
    end if;
    normalized := normalized || jsonb_build_array(jsonb_build_object(
      'product_id', pid,
      'size_id', sid,
      'qty', qty
    ));
  end loop;

  if jsonb_array_length(normalized) = 0 then
    raise exception 'empty items';
  end if;

  partner := coalesce(
    p_partner_id,
    (select id from public.profiles where account_type = 'logistics' order by created_at nulls last limit 1)
  );
  if partner is null then raise exception 'no logistics partner'; end if;

  transfer_id := 'TR-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
  reserve_ref := 'replenish-' || transfer_id;

  -- Hold / deduct from Palestine sellable stock immediately so it cannot be sold.
  perform public.reserve_inventory(normalized, reserve_ref, 'ps');

  insert into public.stock_transfers (
    id, status, origin_location, destination_location,
    logistics_partner_id, expected_arrival, items, notes,
    reserve_ref, created_by, meta
  ) values (
    transfer_id, 'ready_for_pickup', 'ps', 'de',
    partner, p_expected_arrival, normalized, coalesce(p_notes, ''),
    reserve_ref, uid,
    jsonb_build_object(
      'kind', 'germany_replenishment',
      'approvedAt', to_jsonb(now()),
      'approvedBy', to_jsonb(uid)
    )
  )
  returning * into row;

  return row;
end;
$function$;

-- Arrival credits DE without requiring is_admin() (called only from logistics transition).
create or replace function public._credit_de_inventory(p_items jsonb, p_ref text)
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
begin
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
    where product_id = pid and size_id = sid and location = 'de';

    if not found then
      insert into public.inventory (product_id, size_id, quantity, location)
      values (pid, sid, qty, 'de')
      on conflict (product_id, size_id, location)
      do update set quantity = public.inventory.quantity + excluded.quantity, updated_at = now();
    end if;

    insert into public.inventory_movements (product_id, size_id, delta, reason, ref_type, ref_id, created_by, location)
    values (pid, sid, qty, 'replenish_arrive', 'stock_transfer', coalesce(p_ref, 'arrive'), auth.uid(), 'de');
  end loop;
  return true;
end;
$function$;

create or replace function public.logistics_stock_transfer_transition(
  p_transfer_id text,
  p_action text,
  p_note text default null
)
returns public.stock_transfers
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  uid uuid := auth.uid();
  row public.stock_transfers;
  next_status text;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if not (public.is_logistics() or public.is_admin()) then raise exception 'forbidden'; end if;

  select * into row from public.stock_transfers where id = p_transfer_id for update;
  if not found then raise exception 'transfer not found'; end if;
  if public.is_logistics() and row.logistics_partner_id is distinct from uid then
    raise exception 'not assigned';
  end if;

  if p_action = 'confirm_pickup' then
    if row.status is distinct from 'ready_for_pickup' then raise exception 'invalid status'; end if;
    next_status := 'in_transit';
  elsif p_action = 'confirm_arrival' then
    if row.status is distinct from 'in_transit' then raise exception 'invalid status'; end if;
    next_status := 'arrived';
  else
    raise exception 'unknown action';
  end if;

  if next_status = 'arrived' and row.de_credited_at is null then
    perform public._credit_de_inventory(row.items, row.reserve_ref || '-arrive');
  end if;

  update public.stock_transfers
  set
    status = next_status,
    de_credited_at = case
      when next_status = 'arrived' then coalesce(de_credited_at, now())
      else de_credited_at
    end,
    meta = coalesce(meta, '{}'::jsonb) || jsonb_build_object(
      'lastAction', p_action,
      'lastNote', nullif(trim(coalesce(p_note, '')), ''),
      'updatedAt', to_jsonb(now()),
      'updatedBy', to_jsonb(uid)
    ),
    updated_at = now()
  where id = p_transfer_id
  returning * into row;

  return row;
end;
$function$;

create or replace function public.admin_cancel_stock_transfer(
  p_transfer_id text,
  p_note text default null
)
returns public.stock_transfers
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  uid uuid := auth.uid();
  row public.stock_transfers;
begin
  if not public.is_admin() then raise exception 'admin required'; end if;

  select * into row from public.stock_transfers where id = p_transfer_id for update;
  if not found then raise exception 'transfer not found'; end if;
  if row.status is distinct from 'ready_for_pickup' then
    raise exception 'cancel only before pickup';
  end if;

  if row.reserve_ref is not null then
    perform public.release_inventory(row.items, row.reserve_ref, 'ps');
  end if;

  update public.stock_transfers
  set
    status = 'cancelled',
    meta = coalesce(meta, '{}'::jsonb) || jsonb_build_object(
      'cancelledAt', to_jsonb(now()),
      'cancelledBy', to_jsonb(uid),
      'cancelNote', nullif(trim(coalesce(p_note, '')), '')
    ),
    updated_at = now()
  where id = p_transfer_id
  returning * into row;

  return row;
end;
$function$;

revoke all on function public.admin_create_stock_transfer(jsonb, uuid, date, text) from public, anon;
revoke all on function public.logistics_stock_transfer_transition(text, text, text) from public, anon;
revoke all on function public.admin_cancel_stock_transfer(text, text) from public, anon;
revoke all on function public._credit_de_inventory(jsonb, text) from public, anon, authenticated;

grant execute on function public.admin_create_stock_transfer(jsonb, uuid, date, text) to authenticated;
grant execute on function public.logistics_stock_transfer_transition(text, text, text) to authenticated;
grant execute on function public.admin_cancel_stock_transfer(text, text) to authenticated;
