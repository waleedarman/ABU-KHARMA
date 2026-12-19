-- Multi-tier referral rewards: 10% / 20% / 50% coupons + free product.
-- Keep legacy reward_coupon_* columns as aliases for the 10% tier.

alter table public.growth_settings
  add column if not exists reward_coupon_10_points int not null default 300
    check (reward_coupon_10_points > 0),
  add column if not exists reward_coupon_20_points int not null default 600
    check (reward_coupon_20_points > 0),
  add column if not exists reward_coupon_50_points int not null default 1000
    check (reward_coupon_50_points > 0);

update public.growth_settings
set
  reward_coupon_10_points = coalesce(nullif(reward_coupon_10_points, 0), reward_coupon_points, 300),
  reward_coupon_20_points = coalesce(nullif(reward_coupon_20_points, 0), 600),
  reward_coupon_50_points = coalesce(nullif(reward_coupon_50_points, 0), 1000),
  reward_coupon_percent = coalesce(reward_coupon_percent, 10)
where id = 'default';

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
  percent_val numeric(5,2);
  is_gift boolean := false;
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

  -- Legacy 'coupon' = 10% tier
  if kind in ('coupon', 'coupon_10') then
    kind := 'coupon_10';
    need := coalesce(settings.reward_coupon_10_points, settings.reward_coupon_points, 300);
    percent_val := 10;
  elsif kind = 'coupon_20' then
    need := coalesce(settings.reward_coupon_20_points, 600);
    percent_val := 20;
  elsif kind = 'coupon_50' then
    need := coalesce(settings.reward_coupon_50_points, 1000);
    percent_val := 50;
  elsif kind = 'free_product' then
    need := settings.reward_free_product_points;
    is_gift := true;
    percent_val := null;
  else
    return jsonb_build_object('ok', false, 'reason', 'unknown_kind');
  end if;

  if acc.points_balance < need then
    return jsonb_build_object('ok', false, 'reason', 'insufficient_points', 'need', need, 'balance', acc.points_balance);
  end if;

  coupon_id := 'PC-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
  coupon_code := case
    when kind = 'coupon_10' then 'REF10-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6))
    when kind = 'coupon_20' then 'REF20-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6))
    when kind = 'coupon_50' then 'REF50-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6))
    else 'REFGIFT-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6))
  end;

  insert into public.referral_ledger (user_id, delta, reason, ref_type, ref_id, meta)
  values (uid, -need, 'redeem_' || kind, 'coupon', coupon_id, jsonb_build_object('kind', kind, 'percent', percent_val));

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
    case when is_gift then 'free_product' else 'percent' end,
    percent_val,
    case when is_gift then settings.free_product_id else null end,
    case when is_gift then settings.free_size_id else null end,
    'active',
    now() + interval '90 days',
    jsonb_build_object('points_spent', need, 'reward_kind', kind)
  );

  return jsonb_build_object(
    'ok', true,
    'coupon_id', coupon_id,
    'code', coupon_code,
    'kind', kind,
    'percent', percent_val,
    'points_spent', need
  );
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
    reward_coupon_points = coalesce(
      (p_patch->>'reward_coupon_10_points')::int,
      (p_patch->>'reward_coupon_points')::int,
      reward_coupon_points
    ),
    reward_coupon_percent = coalesce((p_patch->>'reward_coupon_percent')::numeric, reward_coupon_percent),
    reward_coupon_10_points = coalesce(
      (p_patch->>'reward_coupon_10_points')::int,
      (p_patch->>'reward_coupon_points')::int,
      reward_coupon_10_points
    ),
    reward_coupon_20_points = coalesce((p_patch->>'reward_coupon_20_points')::int, reward_coupon_20_points),
    reward_coupon_50_points = coalesce((p_patch->>'reward_coupon_50_points')::int, reward_coupon_50_points),
    reward_free_product_points = coalesce((p_patch->>'reward_free_product_points')::int, reward_free_product_points),
    free_product_id = coalesce(nullif(p_patch->>'free_product_id', ''), free_product_id),
    free_size_id = coalesce(nullif(p_patch->>'free_size_id', ''), free_size_id),
    cart_abandon_minutes = coalesce((p_patch->>'cart_abandon_minutes')::int, cart_abandon_minutes),
    cart_recovery_enabled = coalesce((p_patch->>'cart_recovery_enabled')::boolean, cart_recovery_enabled),
    recovery_coupon_enabled = coalesce((p_patch->>'recovery_coupon_enabled')::boolean, recovery_coupon_enabled),
    recovery_coupon_percent = coalesce((p_patch->>'recovery_coupon_percent')::numeric, recovery_coupon_percent),
    recovery_coupon_code_prefix = coalesce(nullif(p_patch->>'recovery_coupon_code_prefix', ''), recovery_coupon_code_prefix),
    updated_at = now()
  where id = 'default'
  returning * into row;
  return row;
end;
$function$;
