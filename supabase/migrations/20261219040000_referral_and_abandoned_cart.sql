-- Refer-a-Friend + Abandoned Cart Recovery (B2C). Separate from loyalty stamps.

-- ── Settings (singleton rows) ───────────────────────────────────────────────
create table if not exists public.growth_settings (
  id text primary key default 'default',
  referral_enabled boolean not null default true,
  points_per_referral int not null default 100 check (points_per_referral >= 0),
  reward_coupon_points int not null default 300 check (reward_coupon_points > 0),
  reward_coupon_percent numeric(5,2) not null default 10 check (reward_coupon_percent > 0 and reward_coupon_percent <= 100),
  reward_free_product_points int not null default 500 check (reward_free_product_points > 0),
  free_product_id text not null default 'black-seed-oil',
  free_size_id text not null default '250',
  cart_abandon_minutes int not null default 30 check (cart_abandon_minutes >= 1),
  cart_recovery_enabled boolean not null default true,
  recovery_coupon_enabled boolean not null default false,
  recovery_coupon_percent numeric(5,2) not null default 5 check (recovery_coupon_percent >= 0 and recovery_coupon_percent <= 100),
  recovery_coupon_code_prefix text not null default 'COMEBACK',
  updated_at timestamptz not null default now(),
  updated_by uuid
);

alter table public.growth_settings enable row level security;

drop policy if exists growth_settings_select on public.growth_settings;
create policy growth_settings_select on public.growth_settings
  for select to authenticated
  using (true);

drop policy if exists growth_settings_admin on public.growth_settings;
create policy growth_settings_admin on public.growth_settings
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

insert into public.growth_settings (id) values ('default')
on conflict (id) do nothing;

-- ── Referral accounts ───────────────────────────────────────────────────────
create table if not exists public.referral_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  code text not null unique,
  points_balance int not null default 0 check (points_balance >= 0),
  points_earned int not null default 0 check (points_earned >= 0),
  points_redeemed int not null default 0 check (points_redeemed >= 0),
  invites_sent int not null default 0,
  signups_count int not null default 0,
  successful_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists referral_accounts_code_idx on public.referral_accounts (code);

alter table public.referral_accounts enable row level security;

drop policy if exists referral_accounts_select_own on public.referral_accounts;
create policy referral_accounts_select_own on public.referral_accounts
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists referral_accounts_admin_write on public.referral_accounts;
create policy referral_accounts_admin_write on public.referral_accounts
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ── Attributions (one referee → one referrer) ───────────────────────────────
create table if not exists public.referral_attributions (
  referee_user_id uuid primary key references auth.users (id) on delete cascade,
  referrer_user_id uuid not null references auth.users (id) on delete cascade,
  code text not null,
  created_at timestamptz not null default now(),
  rewarded_order_id text,
  rewarded_at timestamptz,
  constraint referral_no_self check (referee_user_id <> referrer_user_id)
);

create index if not exists referral_attr_referrer_idx
  on public.referral_attributions (referrer_user_id, rewarded_at);

alter table public.referral_attributions enable row level security;

drop policy if exists referral_attr_select on public.referral_attributions;
create policy referral_attr_select on public.referral_attributions
  for select to authenticated
  using (
    referee_user_id = auth.uid()
    or referrer_user_id = auth.uid()
    or public.is_admin()
  );

-- ── Ledger ──────────────────────────────────────────────────────────────────
create table if not exists public.referral_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  delta int not null,
  reason text not null,
  ref_type text,
  ref_id text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create unique index if not exists referral_ledger_idempotent_idx
  on public.referral_ledger (user_id, reason, ref_id)
  where ref_id is not null;

create index if not exists referral_ledger_user_idx
  on public.referral_ledger (user_id, created_at desc);

alter table public.referral_ledger enable row level security;

drop policy if exists referral_ledger_select on public.referral_ledger;
create policy referral_ledger_select on public.referral_ledger
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- ── Promo coupons (referral + recovery) ─────────────────────────────────────
create table if not exists public.promo_coupons (
  id text primary key,
  code text not null unique,
  user_id uuid references auth.users (id) on delete cascade,
  source text not null check (source in ('referral', 'cart_recovery', 'admin')),
  kind text not null check (kind in ('percent', 'free_product')),
  percent numeric(5,2),
  product_id text,
  size_id text,
  status text not null default 'active' check (status in ('active', 'used', 'expired', 'revoked')),
  used_at timestamptz,
  used_order_id text,
  expires_at timestamptz,
  is_demo boolean not null default false,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists promo_coupons_user_idx on public.promo_coupons (user_id, status);
create index if not exists promo_coupons_code_idx on public.promo_coupons (upper(code));

alter table public.promo_coupons enable row level security;

drop policy if exists promo_coupons_select on public.promo_coupons;
create policy promo_coupons_select on public.promo_coupons
  for select to authenticated
  using (user_id = auth.uid() or user_id is null or public.is_admin());

drop policy if exists promo_coupons_admin on public.promo_coupons;
create policy promo_coupons_admin on public.promo_coupons
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ── Abandoned carts ─────────────────────────────────────────────────────────
create table if not exists public.abandoned_carts (
  id text primary key,
  user_id uuid references auth.users (id) on delete set null,
  guest_key text,
  items jsonb not null default '[]'::jsonb,
  subtotal_cents int not null default 0 check (subtotal_cents >= 0),
  status text not null default 'active'
    check (status in ('active', 'abandoned', 'recovered')),
  last_activity_at timestamptz not null default now(),
  abandoned_at timestamptz,
  recovered_at timestamptz,
  recovered_order_id text,
  recovery_coupon_id text references public.promo_coupons (id),
  is_demo boolean not null default false,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists abandoned_carts_user_idx on public.abandoned_carts (user_id, status);
create index if not exists abandoned_carts_guest_idx on public.abandoned_carts (guest_key, status);
create index if not exists abandoned_carts_status_idx on public.abandoned_carts (status, last_activity_at desc);

alter table public.abandoned_carts enable row level security;

drop policy if exists abandoned_carts_select_own on public.abandoned_carts;
create policy abandoned_carts_select_own on public.abandoned_carts
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists abandoned_carts_insert_own on public.abandoned_carts;
create policy abandoned_carts_insert_own on public.abandoned_carts
  for insert to authenticated
  with check (user_id = auth.uid() or public.is_admin());

drop policy if exists abandoned_carts_update_own on public.abandoned_carts;
create policy abandoned_carts_update_own on public.abandoned_carts
  for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

drop policy if exists abandoned_carts_admin_all on public.abandoned_carts;
create policy abandoned_carts_admin_all on public.abandoned_carts
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Demo analytics facts (do not touch operational inventory)
create table if not exists public.growth_demo_stats (
  day date primary key,
  referral_invites int not null default 0,
  referral_signups int not null default 0,
  referral_success int not null default 0,
  referral_revenue_cents int not null default 0,
  referral_points_issued int not null default 0,
  referral_points_redeemed int not null default 0,
  abandoned_count int not null default 0,
  abandoned_value_cents int not null default 0,
  recovered_count int not null default 0,
  recovered_revenue_cents int not null default 0
);

alter table public.growth_demo_stats enable row level security;

drop policy if exists growth_demo_stats_admin on public.growth_demo_stats;
create policy growth_demo_stats_admin on public.growth_demo_stats
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ── Helpers / RPCs ──────────────────────────────────────────────────────────
create or replace function public.referral_ensure_account(p_user_id uuid default null)
returns public.referral_accounts
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  uid uuid := coalesce(p_user_id, auth.uid());
  row public.referral_accounts;
  new_code text;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if p_user_id is not null and p_user_id is distinct from auth.uid() and not public.is_admin() then
    raise exception 'forbidden';
  end if;

  select * into row from public.referral_accounts where user_id = uid;
  if found then return row; end if;

  new_code := 'AK-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  insert into public.referral_accounts (user_id, code)
  values (uid, new_code)
  on conflict (user_id) do update set updated_at = now()
  returning * into row;
  return row;
end;
$function$;

create or replace function public.referral_apply_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  uid uuid := auth.uid();
  clean text := upper(trim(coalesce(p_code, '')));
  referrer public.referral_accounts;
  settings public.growth_settings;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  select * into settings from public.growth_settings where id = 'default';
  if not coalesce(settings.referral_enabled, true) then
    return jsonb_build_object('ok', false, 'reason', 'disabled');
  end if;
  if clean = '' then
    return jsonb_build_object('ok', false, 'reason', 'empty');
  end if;

  perform public.referral_ensure_account(uid);

  if exists (select 1 from public.referral_attributions where referee_user_id = uid) then
    return jsonb_build_object('ok', false, 'reason', 'already_attributed');
  end if;

  select * into referrer from public.referral_accounts where code = clean;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'invalid_code');
  end if;
  if referrer.user_id = uid then
    return jsonb_build_object('ok', false, 'reason', 'self_referral');
  end if;

  insert into public.referral_attributions (referee_user_id, referrer_user_id, code)
  values (uid, referrer.user_id, clean);

  update public.referral_accounts
  set signups_count = signups_count + 1, updated_at = now()
  where user_id = referrer.user_id;

  return jsonb_build_object('ok', true, 'referrer_id', referrer.user_id, 'code', clean);
end;
$function$;

create or replace function public.referral_credit_on_delivery(p_order_id text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  ord public.orders;
  attr public.referral_attributions;
  settings public.growth_settings;
  pts int;
begin
  select * into ord from public.orders where id = p_order_id for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'order'); end if;
  if ord.status is distinct from 'zugestellt' then
    return jsonb_build_object('ok', false, 'reason', 'not_delivered');
  end if;
  if ord.user_id is null then
    return jsonb_build_object('ok', false, 'reason', 'no_user');
  end if;

  select * into attr from public.referral_attributions
  where referee_user_id = ord.user_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'no_attribution');
  end if;
  if attr.rewarded_at is not null then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;

  select * into settings from public.growth_settings where id = 'default';
  if not coalesce(settings.referral_enabled, true) then
    return jsonb_build_object('ok', false, 'reason', 'disabled');
  end if;
  pts := greatest(0, coalesce(settings.points_per_referral, 100));

  update public.referral_attributions
  set rewarded_order_id = p_order_id, rewarded_at = now()
  where referee_user_id = ord.user_id
    and rewarded_at is null;

  begin
    insert into public.referral_ledger (user_id, delta, reason, ref_type, ref_id, meta)
    values (
      attr.referrer_user_id, pts, 'referral_success', 'order', p_order_id,
      jsonb_build_object('referee', attr.referee_user_id)
    );
  exception when unique_violation then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end;

  update public.referral_accounts
  set
    points_balance = points_balance + pts,
    points_earned = points_earned + pts,
    successful_count = successful_count + 1,
    updated_at = now()
  where user_id = attr.referrer_user_id;

  return jsonb_build_object('ok', true, 'points', pts, 'referrer', attr.referrer_user_id);
end;
$function$;

create or replace function public.referral_redeem_reward(p_kind text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  uid uuid := auth.uid();
  settings public.growth_settings;
  acc public.referral_accounts;
  need int;
  coupon_id text;
  coupon_code text;
  kind text := lower(trim(coalesce(p_kind, '')));
begin
  if uid is null then raise exception 'not authenticated'; end if;
  select * into settings from public.growth_settings where id = 'default';
  if not coalesce(settings.referral_enabled, true) then
    return jsonb_build_object('ok', false, 'reason', 'disabled');
  end if;

  select * into acc from public.referral_accounts where user_id = uid for update;
  if not found then
    acc := public.referral_ensure_account(uid);
    select * into acc from public.referral_accounts where user_id = uid for update;
  end if;

  if kind = 'coupon' then
    need := settings.reward_coupon_points;
  elsif kind = 'free_product' then
    need := settings.reward_free_product_points;
  else
    return jsonb_build_object('ok', false, 'reason', 'unknown_kind');
  end if;

  if acc.points_balance < need then
    return jsonb_build_object('ok', false, 'reason', 'insufficient_points', 'need', need, 'balance', acc.points_balance);
  end if;

  coupon_id := 'PC-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
  coupon_code := case
    when kind = 'coupon' then 'REF10-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6))
    else 'REFGIFT-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6))
  end;

  insert into public.referral_ledger (user_id, delta, reason, ref_type, ref_id, meta)
  values (uid, -need, 'redeem_' || kind, 'coupon', coupon_id, jsonb_build_object('kind', kind));

  update public.referral_accounts
  set
    points_balance = points_balance - need,
    points_redeemed = points_redeemed + need,
    updated_at = now()
  where user_id = uid;

  insert into public.promo_coupons (
    id, code, user_id, source, kind, percent, product_id, size_id, status, expires_at, meta
  ) values (
    coupon_id,
    coupon_code,
    uid,
    'referral',
    case when kind = 'coupon' then 'percent' else 'free_product' end,
    case when kind = 'coupon' then settings.reward_coupon_percent else null end,
    case when kind = 'free_product' then settings.free_product_id else null end,
    case when kind = 'free_product' then settings.free_size_id else null end,
    'active',
    now() + interval '90 days',
    jsonb_build_object('points_spent', need)
  );

  return jsonb_build_object(
    'ok', true,
    'coupon_id', coupon_id,
    'code', coupon_code,
    'kind', kind,
    'points_spent', need
  );
end;
$function$;

create or replace function public.promo_validate_coupon(p_code text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  uid uuid := auth.uid();
  clean text := upper(trim(coalesce(p_code, '')));
  c public.promo_coupons;
begin
  if clean = '' then
    return jsonb_build_object('ok', false, 'reason', 'empty');
  end if;
  select * into c from public.promo_coupons where upper(code) = clean;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;
  if c.status is distinct from 'active' then
    return jsonb_build_object('ok', false, 'reason', 'not_active', 'status', c.status);
  end if;
  if c.expires_at is not null and c.expires_at < now() then
    return jsonb_build_object('ok', false, 'reason', 'expired');
  end if;
  if c.user_id is not null and uid is not null and c.user_id is distinct from uid then
    return jsonb_build_object('ok', false, 'reason', 'wrong_user');
  end if;
  if c.user_id is not null and uid is null then
    return jsonb_build_object('ok', false, 'reason', 'auth_required');
  end if;
  return jsonb_build_object(
    'ok', true,
    'id', c.id,
    'code', c.code,
    'kind', c.kind,
    'percent', c.percent,
    'product_id', c.product_id,
    'size_id', c.size_id,
    'source', c.source
  );
end;
$function$;

create or replace function public.promo_mark_used(p_code text, p_order_id text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  uid uuid := auth.uid();
  clean text := upper(trim(coalesce(p_code, '')));
  c public.promo_coupons;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  select * into c from public.promo_coupons where upper(code) = clean for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'invalid'); end if;
  if c.status = 'used' and c.used_order_id = p_order_id then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  if c.status is distinct from 'active' then
    return jsonb_build_object('ok', false, 'reason', 'not_active');
  end if;
  if c.user_id is not null and c.user_id is distinct from uid then
    return jsonb_build_object('ok', false, 'reason', 'wrong_user');
  end if;
  update public.promo_coupons
  set status = 'used', used_at = now(), used_order_id = p_order_id
  where id = c.id;
  return jsonb_build_object('ok', true, 'id', c.id);
end;
$function$;

create or replace function public.cart_upsert_snapshot(
  p_items jsonb,
  p_subtotal_cents int default 0,
  p_guest_key text default null,
  p_cart_id text default null
)
returns public.abandoned_carts
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  uid uuid := auth.uid();
  settings public.growth_settings;
  cart_id text := coalesce(nullif(trim(p_cart_id), ''), 'CART-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)));
  row public.abandoned_carts;
  item_count int;
begin
  select * into settings from public.growth_settings where id = 'default';
  item_count := case when jsonb_typeof(p_items) = 'array' then jsonb_array_length(p_items) else 0 end;

  if uid is not null then
    select * into row from public.abandoned_carts
    where user_id = uid and status in ('active', 'abandoned')
    order by updated_at desc limit 1 for update;
  elsif nullif(trim(coalesce(p_guest_key, '')), '') is not null then
    select * into row from public.abandoned_carts
    where guest_key = p_guest_key and status in ('active', 'abandoned')
    order by updated_at desc limit 1 for update;
  end if;

  if item_count = 0 then
    if found then
      update public.abandoned_carts
      set items = '[]'::jsonb, subtotal_cents = 0, status = 'active',
          last_activity_at = now(), abandoned_at = null, updated_at = now()
      where id = row.id
      returning * into row;
      return row;
    end if;
    return null;
  end if;

  if found then
    update public.abandoned_carts
    set
      items = coalesce(p_items, '[]'::jsonb),
      subtotal_cents = greatest(0, coalesce(p_subtotal_cents, 0)),
      status = 'active',
      last_activity_at = now(),
      abandoned_at = null,
      user_id = coalesce(uid, user_id),
      guest_key = coalesce(nullif(trim(p_guest_key), ''), guest_key),
      updated_at = now()
    where id = row.id
    returning * into row;
    return row;
  end if;

  insert into public.abandoned_carts (
    id, user_id, guest_key, items, subtotal_cents, status, last_activity_at
  ) values (
    cart_id, uid, nullif(trim(p_guest_key), ''), coalesce(p_items, '[]'::jsonb),
    greatest(0, coalesce(p_subtotal_cents, 0)), 'active', now()
  ) returning * into row;
  return row;
end;
$function$;

create or replace function public.cart_mark_abandoned()
returns int
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  mins int;
  n int;
begin
  select cart_abandon_minutes into mins from public.growth_settings where id = 'default';
  mins := greatest(1, coalesce(mins, 30));
  update public.abandoned_carts
  set status = 'abandoned', abandoned_at = coalesce(abandoned_at, now()), updated_at = now()
  where status = 'active'
    and last_activity_at < now() - make_interval(mins => mins)
    and jsonb_array_length(items) > 0;
  get diagnostics n = row_count;
  return n;
end;
$function$;

create or replace function public.cart_mark_recovered(p_cart_id text, p_order_id text)
returns public.abandoned_carts
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  uid uuid := auth.uid();
  row public.abandoned_carts;
begin
  select * into row from public.abandoned_carts where id = p_cart_id for update;
  if not found then raise exception 'cart not found'; end if;
  if not public.is_admin() and (uid is null or row.user_id is distinct from uid) then
    raise exception 'forbidden';
  end if;
  if row.status = 'recovered' and row.recovered_order_id = p_order_id then
    return row;
  end if;
  if row.status = 'recovered' then
    raise exception 'already recovered';
  end if;
  update public.abandoned_carts
  set status = 'recovered', recovered_at = now(), recovered_order_id = p_order_id, updated_at = now()
  where id = p_cart_id
  returning * into row;
  return row;
end;
$function$;

create or replace function public.admin_update_growth_settings(p_patch jsonb)
returns public.growth_settings
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  row public.growth_settings;
begin
  if not public.is_admin() then raise exception 'admin required'; end if;
  update public.growth_settings
  set
    referral_enabled = coalesce((p_patch->>'referral_enabled')::boolean, referral_enabled),
    points_per_referral = coalesce((p_patch->>'points_per_referral')::int, points_per_referral),
    reward_coupon_points = coalesce((p_patch->>'reward_coupon_points')::int, reward_coupon_points),
    reward_coupon_percent = coalesce((p_patch->>'reward_coupon_percent')::numeric, reward_coupon_percent),
    reward_free_product_points = coalesce((p_patch->>'reward_free_product_points')::int, reward_free_product_points),
    free_product_id = coalesce(nullif(p_patch->>'free_product_id', ''), free_product_id),
    free_size_id = coalesce(nullif(p_patch->>'free_size_id', ''), free_size_id),
    cart_abandon_minutes = coalesce((p_patch->>'cart_abandon_minutes')::int, cart_abandon_minutes),
    cart_recovery_enabled = coalesce((p_patch->>'cart_recovery_enabled')::boolean, cart_recovery_enabled),
    recovery_coupon_enabled = coalesce((p_patch->>'recovery_coupon_enabled')::boolean, recovery_coupon_enabled),
    recovery_coupon_percent = coalesce((p_patch->>'recovery_coupon_percent')::numeric, recovery_coupon_percent),
    recovery_coupon_code_prefix = coalesce(nullif(p_patch->>'recovery_coupon_code_prefix', ''), recovery_coupon_code_prefix),
    updated_at = now(),
    updated_by = auth.uid()
  where id = 'default'
  returning * into row;
  return row;
end;
$function$;

-- Hook referral credit into B2C delivery transition
create or replace function public.logistics_b2c_transition(
  p_order_id text,
  p_action text,
  p_note text default null,
  p_proof text default null
)
returns public.orders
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
    begin
      perform public.referral_credit_on_delivery(p_order_id);
    exception when others then
      null;
    end;
  end if;

  return ord;
end;
$function$;

revoke all on function public.referral_ensure_account(uuid) from public, anon;
revoke all on function public.referral_apply_code(text) from public, anon;
revoke all on function public.referral_credit_on_delivery(text) from public, anon;
revoke all on function public.referral_redeem_reward(text) from public, anon;
revoke all on function public.promo_validate_coupon(text) from public, anon;
revoke all on function public.promo_mark_used(text, text) from public, anon;
revoke all on function public.cart_upsert_snapshot(jsonb, int, text, text) from public, anon;
revoke all on function public.cart_mark_abandoned() from public, anon;
revoke all on function public.cart_mark_recovered(text, text) from public, anon;
revoke all on function public.admin_update_growth_settings(jsonb) from public, anon;

grant execute on function public.referral_ensure_account(uuid) to authenticated;
grant execute on function public.referral_apply_code(text) to authenticated;
grant execute on function public.referral_credit_on_delivery(text) to authenticated, service_role;
grant execute on function public.referral_redeem_reward(text) to authenticated;
grant execute on function public.promo_validate_coupon(text) to authenticated, anon;
grant execute on function public.promo_mark_used(text, text) to authenticated;
grant execute on function public.cart_upsert_snapshot(jsonb, int, text, text) to authenticated, anon;
grant execute on function public.cart_mark_abandoned() to authenticated;
grant execute on function public.cart_mark_recovered(text, text) to authenticated;
grant execute on function public.admin_update_growth_settings(jsonb) to authenticated;

-- Stable demo stats (90 days) for admin / MI
do $$
declare
  anchor date := date '2026-12-18';
begin
  if (select count(*) from public.growth_demo_stats) > 0 then
    return;
  end if;
  insert into public.growth_demo_stats (
    day, referral_invites, referral_signups, referral_success, referral_revenue_cents,
    referral_points_issued, referral_points_redeemed,
    abandoned_count, abandoned_value_cents, recovered_count, recovered_revenue_cents
  )
  select
    (anchor - (89 - g))::date,
    greatest(1, round(8 + 3 * sin(g / 7.0))::int),
    greatest(0, round(3 + 2 * sin(g / 5.0))::int),
    greatest(0, round(1.5 + 1.2 * sin(g / 9.0))::int),
    greatest(0, round((1.5 + 1.2 * sin(g / 9.0)) * 2890)::int),
    greatest(0, round((1.5 + 1.2 * sin(g / 9.0)) * 100)::int),
    greatest(0, round(40 + 20 * cos(g / 11.0))::int),
    greatest(2, round(12 + 4 * sin(g / 6.0))::int),
    greatest(1000, round((12 + 4 * sin(g / 6.0)) * 2450)::int),
    greatest(0, round(3 + 1.5 * cos(g / 8.0))::int),
    greatest(0, round((3 + 1.5 * cos(g / 8.0)) * 2680)::int)
  from generate_series(0, 89) g;
end $$;

-- Demo abandoned carts for admin table (is_demo = true)
insert into public.abandoned_carts (
  id, user_id, items, subtotal_cents, status, last_activity_at, abandoned_at, is_demo, meta
)
select * from (values
  (
    'CART-DEMO-001',
    null::uuid,
    '[{"product_id":"black-seed-oil","size_id":"250","qty":2},{"product_id":"qizha-paste","size_id":"200g","qty":1}]'::jsonb,
    4070,
    'abandoned',
    now() - interval '2 hours',
    now() - interval '90 minutes',
    true,
    '{"city":"Berlin","label":"Demo guest"}'::jsonb
  ),
  (
    'CART-DEMO-002',
    null::uuid,
    '[{"product_id":"gefiltert","size_id":"250","qty":1},{"product_id":"gift-set","size_id":"set","qty":1}]'::jsonb,
    5280,
    'abandoned',
    now() - interval '5 hours',
    now() - interval '4 hours',
    true,
    '{"city":"Munich","label":"Demo guest"}'::jsonb
  ),
  (
    'CART-DEMO-003',
    null::uuid,
    '[{"product_id":"ungefiltert","size_id":"500","qty":1}]'::jsonb,
    2290,
    'recovered',
    now() - interval '1 day',
    now() - interval '23 hours',
    true,
    '{"city":"Hamburg","recovered_demo":true}'::jsonb
  )
) as v(id, user_id, items, subtotal_cents, status, last_activity_at, abandoned_at, is_demo, meta)
where not exists (select 1 from public.abandoned_carts where is_demo = true limit 1);

update public.abandoned_carts
set recovered_at = now() - interval '20 hours', recovered_order_id = 'ORD-DEMO-RECOVER'
where id = 'CART-DEMO-003' and recovered_at is null;
