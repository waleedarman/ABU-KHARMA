-- ============================================================================
-- #2 Inventory: only admins may increase stock arbitrarily.
--     release_inventory only returns qty previously reserved by the caller (or admin).
-- #7 Loyalty / Game: clients may SELECT; all mutations go through SECURITY DEFINER RPCs.
-- ============================================================================

-- ---------- Inventory ----------
create or replace function public.admin_add_inventory(p_items jsonb, p_ref_id text default null)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  item jsonb;
  pid text;
  sid text;
  qty int;
begin
  if not public.is_admin() then
    raise exception 'admin required';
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
    where product_id = pid and size_id = sid;

    if not found then
      insert into public.inventory (product_id, size_id, quantity)
      values (pid, sid, qty)
      on conflict (product_id, size_id)
      do update set quantity = public.inventory.quantity + excluded.quantity, updated_at = now();
    end if;

    insert into public.inventory_movements (product_id, size_id, delta, reason, ref_type, ref_id, created_by)
    values (pid, sid, qty, 'admin_restock', 'admin', coalesce(p_ref_id, 'restock'), auth.uid());
  end loop;

  return true;
end;
$$;

revoke all on function public.admin_add_inventory(jsonb, text) from public, anon, authenticated;
grant execute on function public.admin_add_inventory(jsonb, text) to authenticated, service_role;

create or replace function public.release_inventory(p_items jsonb, p_ref_id text default null)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  item jsonb;
  pid text;
  sid text;
  qty int;
  reserved_net int;
  uid uuid := auth.uid();
  ref text := coalesce(nullif(p_ref_id, ''), 'release');
begin
  if uid is null then
    raise exception 'not authenticated';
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
      -- order_reserve deltas are negative; order_release deltas are positive.
      -- outstanding reserved qty = -sum(delta) across both reasons for this ref.
      select coalesce(-sum(delta), 0)::int into reserved_net
      from public.inventory_movements
      where product_id = pid
        and size_id = sid
        and created_by = uid
        and ref_id = ref
        and reason in ('order_reserve', 'order_release');

      if reserved_net < qty then
        raise exception 'release exceeds reserved stock for % / %', pid, sid;
      end if;
    end if;

    update public.inventory
    set quantity = quantity + qty, updated_at = now()
    where product_id = pid and size_id = sid;

    if not found then
      insert into public.inventory (product_id, size_id, quantity)
      values (pid, sid, qty)
      on conflict (product_id, size_id)
      do update set quantity = public.inventory.quantity + excluded.quantity, updated_at = now();
    end if;

    insert into public.inventory_movements (product_id, size_id, delta, reason, ref_type, ref_id, created_by)
    values (pid, sid, qty, 'order_release', 'order', ref, uid);
  end loop;

  return true;
end;
$$;

revoke all on function public.release_inventory(jsonb, text) from public, anon;
grant execute on function public.release_inventory(jsonb, text) to authenticated, service_role;

-- ---------- Loyalty: lock table writes; RPCs only ----------
drop policy if exists loyalty_update_own_or_admin on public.loyalty_accounts;
drop policy if exists loyalty_upsert_own_or_admin on public.loyalty_accounts;

-- Keep select; no direct insert/update for customers
create policy loyalty_admin_write
  on public.loyalty_accounts
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create or replace function public.loyalty_ensure_account()
returns public.loyalty_accounts
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  uid uuid := auth.uid();
  row public.loyalty_accounts;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  select * into row from public.loyalty_accounts where user_id = uid;
  if found then return row; end if;
  insert into public.loyalty_accounts (
    user_id, stamps, cycle, stamped_order_ids,
    discount_unlocked, discount_redeemed, free_bottle_available, free_bottle_reserved, updated_at
  ) values (uid, 0, 1, '{}', false, false, false, false, now())
  on conflict (user_id) do update set updated_at = public.loyalty_accounts.updated_at
  returning * into row;
  return row;
end;
$$;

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

  select * into ord from public.orders where id = p_order_id;
  if not found then raise exception 'order not found'; end if;
  if ord.status is distinct from 'zugestellt' then raise exception 'order not delivered'; end if;
  if not public.is_admin() and ord.user_id is distinct from uid then
    raise exception 'forbidden';
  end if;
  if coalesce((ord.rewards->>'loyaltyReward')::boolean, false)
     or coalesce((ord.rewards->>'isFreeBottle')::boolean, false) then
    raise exception 'reward order';
  end if;
  if (ord.total_cents::numeric / 100.0) < cfg_min then
    raise exception 'below minimum';
  end if;

  row := public.loyalty_ensure_account();
  -- ensure row for order owner
  if ord.user_id is distinct from uid then
    select * into row from public.loyalty_accounts where user_id = ord.user_id;
    if not found then
      insert into public.loyalty_accounts (
        user_id, stamps, cycle, stamped_order_ids,
        discount_unlocked, discount_redeemed, free_bottle_available, free_bottle_reserved, updated_at
      ) values (ord.user_id, 0, 1, '{}', false, false, false, false, now())
      returning * into row;
    end if;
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

create or replace function public.loyalty_reserve_free_bottle()
returns public.loyalty_accounts
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  row public.loyalty_accounts;
begin
  row := public.loyalty_ensure_account();
  if not (row.free_bottle_available or row.stamps >= 8) then
    raise exception 'not ready';
  end if;
  update public.loyalty_accounts
  set free_bottle_available = true, free_bottle_reserved = true, updated_at = now()
  where user_id = auth.uid()
  returning * into row;
  return row;
end;
$$;

create or replace function public.loyalty_release_free_bottle()
returns public.loyalty_accounts
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  row public.loyalty_accounts;
begin
  row := public.loyalty_ensure_account();
  update public.loyalty_accounts
  set free_bottle_reserved = false, updated_at = now()
  where user_id = auth.uid()
  returning * into row;
  return row;
end;
$$;

create or replace function public.loyalty_confirm_free_bottle(p_order_id text default null)
returns public.loyalty_accounts
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  row public.loyalty_accounts;
  overflow int;
begin
  row := public.loyalty_ensure_account();
  if not (row.free_bottle_available or row.free_bottle_reserved or row.stamps >= 8) then
    raise exception 'not ready';
  end if;
  overflow := greatest(0, row.stamps - 8);
  update public.loyalty_accounts
  set
    stamps = overflow,
    cycle = cycle + 1,
    free_bottle_available = false,
    free_bottle_reserved = false,
    stamped_order_ids = case
      when p_order_id is null then stamped_order_ids
      else array_append(coalesce(stamped_order_ids, '{}'), 'redeem:' || p_order_id)
    end,
    updated_at = now()
  where user_id = auth.uid()
  returning * into row;
  return row;
end;
$$;

create or replace function public.loyalty_mark_discount_redeemed(p_order_id text default null)
returns public.loyalty_accounts
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  row public.loyalty_accounts;
begin
  row := public.loyalty_ensure_account();
  if not row.discount_unlocked or row.discount_redeemed then
    raise exception 'unavailable';
  end if;
  update public.loyalty_accounts
  set
    discount_redeemed = true,
    stamped_order_ids = case
      when p_order_id is null then stamped_order_ids
      else array_append(coalesce(stamped_order_ids, '{}'), 'discount:' || p_order_id)
    end,
    updated_at = now()
  where user_id = auth.uid()
  returning * into row;
  return row;
end;
$$;

revoke all on function public.loyalty_ensure_account() from public, anon;
revoke all on function public.loyalty_credit_delivery(text) from public, anon;
revoke all on function public.loyalty_reserve_free_bottle() from public, anon;
revoke all on function public.loyalty_release_free_bottle() from public, anon;
revoke all on function public.loyalty_confirm_free_bottle(text) from public, anon;
revoke all on function public.loyalty_mark_discount_redeemed(text) from public, anon;
grant execute on function public.loyalty_ensure_account() to authenticated, service_role;
grant execute on function public.loyalty_credit_delivery(text) to authenticated, service_role;
grant execute on function public.loyalty_reserve_free_bottle() to authenticated, service_role;
grant execute on function public.loyalty_release_free_bottle() to authenticated, service_role;
grant execute on function public.loyalty_confirm_free_bottle(text) to authenticated, service_role;
grant execute on function public.loyalty_mark_discount_redeemed(text) to authenticated, service_role;

-- ---------- Game: lock table writes; RPCs only ----------
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.game_attempts'::regclass
      and conname = 'game_attempts_user_id_key'
  ) then
    alter table public.game_attempts
      add constraint game_attempts_user_id_key unique (user_id);
  end if;
end $$;

drop policy if exists game_insert_own on public.game_attempts;
drop policy if exists game_update_own_or_admin on public.game_attempts;

create policy game_admin_write
  on public.game_attempts
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create or replace function public.game_save_attempt(p_score int, p_level_scores jsonb default '[]'::jsonb)
returns public.game_attempts
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  uid uuid := auth.uid();
  existing public.game_attempts;
  scores int[];
  i int;
  required int[] := array[100, 180, 280];
  rewards int[] := array[5, 10, 15];
  highest int := 0;
  percent int := 0;
  validated jsonb := '[]'::jsonb;
  lvl_score int;
  max_score int := 560;
  prior_paid boolean;
begin
  if uid is null then raise exception 'not authenticated'; end if;

  select * into existing from public.game_attempts where user_id = uid;
  if found and existing.completed then
    return existing;
  end if;

  -- first-purchase-only: block if any paid non-cancelled order exists
  select exists (
    select 1 from public.orders o
    where o.user_id = uid
      and o.status is distinct from 'storniert'
      and o.total_cents > 0
      and coalesce((o.rewards->>'loyaltyReward')::boolean, false) is not true
  ) into prior_paid;
  if prior_paid then
    raise exception 'already purchased';
  end if;

  for i in 1..least(3, coalesce(jsonb_array_length(p_level_scores), 0)) loop
    lvl_score := greatest(0, coalesce((p_level_scores->>(i-1))::int, 0));
    if lvl_score < required[i] then
      exit;
    end if;
    validated := validated || to_jsonb(lvl_score);
    highest := i;
    percent := rewards[i];
  end loop;

  insert into public.game_attempts as g (
    user_id, completed, score, level_scores, highest_completed_level,
    discount_percent, reward_status, applied_to_order_id, completed_at, skipped_invite, updated_at
  ) values (
    uid, true,
    greatest(0, least(max_score, coalesce(p_score, 0))),
    validated, highest, percent,
    case when percent > 0 then 'validated' else 'no-reward' end,
    null, now(), false, now()
  )
  on conflict (user_id) do update
  set
    completed = true,
    score = excluded.score,
    level_scores = excluded.level_scores,
    highest_completed_level = excluded.highest_completed_level,
    discount_percent = excluded.discount_percent,
    reward_status = excluded.reward_status,
    completed_at = excluded.completed_at,
    skipped_invite = false,
    updated_at = now()
  where g.completed is not true
  returning * into existing;

  if existing is null then
    select * into existing from public.game_attempts where user_id = uid;
  end if;
  return existing;
end;
$$;

create or replace function public.game_mark_skipped()
returns public.game_attempts
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  uid uuid := auth.uid();
  existing public.game_attempts;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  select * into existing from public.game_attempts where user_id = uid;
  if found and existing.completed then return existing; end if;

  insert into public.game_attempts (
    user_id, completed, score, level_scores, highest_completed_level,
    discount_percent, reward_status, applied_to_order_id, completed_at, skipped_invite, updated_at
  ) values (uid, false, 0, '[]'::jsonb, 0, 0, 'skipped', null, null, true, now())
  on conflict (user_id) do update
  set skipped_invite = true, reward_status = 'skipped', updated_at = now()
  where public.game_attempts.completed is not true
  returning * into existing;

  return existing;
end;
$$;

create or replace function public.game_mark_discount_applied(p_order_id text)
returns public.game_attempts
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  uid uuid := auth.uid();
  existing public.game_attempts;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  select * into existing from public.game_attempts where user_id = uid;
  if not found or not existing.completed then
    raise exception 'no reward';
  end if;
  if existing.applied_to_order_id is not null then
    return existing;
  end if;
  update public.game_attempts
  set applied_to_order_id = p_order_id, updated_at = now()
  where user_id = uid
  returning * into existing;
  return existing;
end;
$$;

revoke all on function public.game_save_attempt(int, jsonb) from public, anon;
revoke all on function public.game_mark_skipped() from public, anon;
revoke all on function public.game_mark_discount_applied(text) from public, anon;
grant execute on function public.game_save_attempt(int, jsonb) to authenticated, service_role;
grant execute on function public.game_mark_skipped() to authenticated, service_role;
grant execute on function public.game_mark_discount_applied(text) to authenticated, service_role;
