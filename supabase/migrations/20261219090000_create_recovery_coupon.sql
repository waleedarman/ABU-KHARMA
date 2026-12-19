-- Missing RPC used by AbandonedCartService.claimRecoveryCoupon
create or replace function public.create_recovery_coupon()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  uid uuid := auth.uid();
  settings public.growth_settings;
  coupon_id text;
  coupon_code text;
  prefix text;
  pct numeric(5,2);
begin
  if uid is null then raise exception 'not authenticated'; end if;
  select * into settings from public.growth_settings where id = 'default';
  if not coalesce(settings.cart_recovery_enabled, false) then
    return jsonb_build_object('ok', false, 'reason', 'recovery_disabled');
  end if;
  if not coalesce(settings.recovery_coupon_enabled, false) then
    return jsonb_build_object('ok', false, 'reason', 'coupon_disabled');
  end if;

  if exists (
    select 1 from public.promo_coupons
    where user_id = uid and source = 'cart_recovery' and status = 'active'
      and (expires_at is null or expires_at > now())
  ) then
    select id, code, percent into coupon_id, coupon_code, pct
    from public.promo_coupons
    where user_id = uid and source = 'cart_recovery' and status = 'active'
    order by created_at desc nulls last
    limit 1;
    return jsonb_build_object('ok', true, 'duplicate', true, 'coupon_id', coupon_id, 'code', coupon_code, 'percent', pct, 'kind', 'percent');
  end if;

  prefix := upper(coalesce(nullif(trim(settings.recovery_coupon_code_prefix), ''), 'COMEBACK'));
  pct := coalesce(settings.recovery_coupon_percent, 5);
  coupon_id := 'PC-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
  coupon_code := prefix || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  insert into public.promo_coupons (
    id, code, user_id, source, kind, percent, status, expires_at, meta
  ) values (
    coupon_id,
    coupon_code,
    uid,
    'cart_recovery',
    'percent',
    pct,
    'active',
    now() + interval '14 days',
    jsonb_build_object('source', 'abandoned_cart_recovery')
  );

  return jsonb_build_object(
    'ok', true,
    'coupon_id', coupon_id,
    'code', coupon_code,
    'percent', pct,
    'kind', 'percent'
  );
end;
$function$;

revoke all on function public.create_recovery_coupon() from public, anon;
grant execute on function public.create_recovery_coupon() to authenticated;

update public.growth_settings
set cart_recovery_enabled = true,
    recovery_coupon_enabled = true,
    recovery_coupon_percent = coalesce(nullif(recovery_coupon_percent, 0), 5)
where id = 'default';
