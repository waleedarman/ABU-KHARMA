-- Public invite lookup (first name only) + pending points on eligible member order.

alter table public.referral_attributions
  add column if not exists pending_order_id text,
  add column if not exists pending_at timestamptz;

create index if not exists referral_attr_pending_order_idx
  on public.referral_attributions (pending_order_id)
  where pending_order_id is not null;

create or replace function public.referral_lookup_invite(p_code text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  clean text := upper(trim(coalesce(p_code, '')));
  referrer public.referral_accounts;
  settings public.growth_settings;
  fname text;
  acct text;
begin
  select * into settings from public.growth_settings where id = 'default';
  if not coalesce(settings.referral_enabled, true) then
    return jsonb_build_object('ok', false, 'reason', 'disabled');
  end if;
  if clean = '' then
    return jsonb_build_object('ok', false, 'reason', 'empty');
  end if;

  select * into referrer from public.referral_accounts where code = clean;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'invalid_code');
  end if;

  select account_type, first_name into acct, fname
  from public.profiles
  where id = referrer.user_id;

  if coalesce(acct, '') is distinct from 'b2c' then
    return jsonb_build_object('ok', false, 'reason', 'invalid_code');
  end if;

  return jsonb_build_object(
    'ok', true,
    'code', clean,
    'firstName', nullif(trim(coalesce(fname, '')), '')
  );
end;
$function$;

revoke all on function public.referral_lookup_invite(text) from public;
grant execute on function public.referral_lookup_invite(text) to anon, authenticated;

create or replace function public.referral_mark_pending_on_order()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  settings public.growth_settings;
begin
  if NEW.user_id is null then
    return NEW;
  end if;

  select * into settings from public.growth_settings where id = 'default';
  if not coalesce(settings.referral_enabled, true) then
    return NEW;
  end if;

  update public.referral_attributions
  set
    pending_order_id = NEW.id,
    pending_at = now()
  where referee_user_id = NEW.user_id
    and rewarded_at is null
    and pending_order_id is null;

  return NEW;
end;
$function$;

drop trigger if exists trg_referral_mark_pending_on_order on public.orders;
create trigger trg_referral_mark_pending_on_order
  after insert on public.orders
  for each row
  execute function public.referral_mark_pending_on_order();

-- Backfill pending from earliest member order per unrewarded attribution.
with first_orders as (
  select distinct on (o.user_id)
    o.user_id,
    o.id as order_id,
    o.created_at
  from public.orders o
  where o.user_id is not null
  order by o.user_id, o.created_at asc nulls last
)
update public.referral_attributions a
set
  pending_order_id = f.order_id,
  pending_at = coalesce(f.created_at, now())
from first_orders f
where a.referee_user_id = f.user_id
  and a.rewarded_at is null
  and a.pending_order_id is null;
