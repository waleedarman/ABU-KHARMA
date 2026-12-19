-- Allow guests to re-fetch their own order by id + email (no auth.uid).
create or replace function public.get_b2c_guest_order(p_order_id text, p_guest_email text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  ord public.orders;
  email text := lower(trim(coalesce(p_guest_email, '')));
  items jsonb;
begin
  if coalesce(nullif(trim(p_order_id), ''), '') is null then
    return jsonb_build_object('ok', false, 'reason', 'order_id');
  end if;
  if email is null or position('@' in email) = 0 then
    return jsonb_build_object('ok', false, 'reason', 'email');
  end if;

  select * into ord from public.orders where id = p_order_id;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if ord.user_id is not null then
    return jsonb_build_object('ok', false, 'reason', 'not_guest');
  end if;
  if lower(coalesce(ord.shipping_address->>'email', ord.rewards->>'guestEmail', '')) is distinct from email then
    return jsonb_build_object('ok', false, 'reason', 'email_mismatch');
  end if;

  select coalesce(jsonb_agg(to_jsonb(i) order by i.id), '[]'::jsonb)
    into items
  from public.order_items i
  where i.order_id = ord.id;

  return jsonb_build_object(
    'ok', true,
    'order', to_jsonb(ord),
    'items', items
  );
end;
$function$;

revoke all on function public.get_b2c_guest_order(text, text) from public;
grant execute on function public.get_b2c_guest_order(text, text) to anon, authenticated;
