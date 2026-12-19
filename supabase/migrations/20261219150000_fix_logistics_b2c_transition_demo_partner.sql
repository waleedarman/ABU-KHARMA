-- Demo logistics: allow partners to act on sentinel-assigned shipments and claim them.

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
  demo_partner uuid := 'a1111111-b222-c333-d444-e55555555555';
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if not (public.is_logistics() or public.is_admin()) then raise exception 'forbidden'; end if;

  select * into ord from public.orders where id = p_order_id for update;
  if not found then raise exception 'order not found'; end if;

  if public.is_logistics() then
    if ord.logistics_partner_id is null then
      raise exception 'not assigned';
    end if;
    if ord.logistics_partner_id is distinct from uid
       and ord.logistics_partner_id is distinct from demo_partner then
      raise exception 'not assigned';
    end if;
    if ord.logistics_partner_id is distinct from uid then
      update public.orders
      set logistics_partner_id = uid, updated_at = now()
      where id = p_order_id
      returning * into ord;
    end if;
  end if;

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

update public.profiles p
set account_type = 'logistics'
from auth.users u
where u.id = p.id
  and lower(u.email) = 'logistics@abukharma.demo'
  and coalesce(p.account_type, '') is distinct from 'logistics';
