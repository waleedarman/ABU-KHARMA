-- Allow assigned logistics partner to update commercial shipment/status
create or replace function public.enforce_commercial_order_update()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  customer_statuses text[] := array[
    'pending_review',
    'awaiting_clarification',
    'offer_sent',
    'revision_requested',
    'awaiting_confirmation',
    'delivered',
    'cancelled'
  ];
  partner text;
begin
  if public.is_admin() then
    return NEW;
  end if;

  -- Assigned logistics partner may update status + shipment only.
  if public.is_logistics() then
    partner := coalesce(OLD.shipment->>'assignedPartnerId', '');
    if partner is not null
       and partner <> ''
       and partner = (select auth.uid())::text
       and NEW.user_id is not distinct from OLD.user_id
       and NEW.total_cents is not distinct from OLD.total_cents
       and NEW.offers is not distinct from OLD.offers
       and NEW.inventory_allocation is not distinct from OLD.inventory_allocation
       and NEW.payment is not distinct from OLD.payment then
      return NEW;
    end if;
    raise exception 'logistics cannot modify this commercial order';
  end if;

  if NEW.user_id is distinct from OLD.user_id then
    raise exception 'cannot reassign commercial order owner';
  end if;

  if NEW.total_cents is distinct from OLD.total_cents then
    raise exception 'customers cannot change commercial totals';
  end if;

  if NEW.offers is distinct from OLD.offers then
    raise exception 'customers cannot modify commercial offers';
  end if;

  if NEW.inventory_allocation is distinct from OLD.inventory_allocation then
    raise exception 'customers cannot modify inventory allocation';
  end if;

  if NEW.payment is distinct from OLD.payment then
    raise exception 'customers cannot modify payment records';
  end if;

  if NEW.shipment is distinct from OLD.shipment then
    raise exception 'customers cannot modify shipment records';
  end if;

  if NEW.status is distinct from OLD.status
     and not (NEW.status = any (customer_statuses)) then
    raise exception 'customers cannot set commercial status %', NEW.status;
  end if;

  return NEW;
end;
$function$;

revoke all on function public.enforce_commercial_order_update() from public, anon, authenticated;

-- Harden B2C pickup: assigned partner can pick up from early statuses stuck without versendet
create or replace function public.logistics_b2c_transition(p_order_id text, p_action text, p_note text default null, p_proof text default null)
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

  if p_action = 'confirm_pickup' then
    if ord.status in ('zustellung', 'zugestellt', 'storniert', 'retoure') then
      raise exception 'invalid status';
    end if;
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
    raise exception 'unknown action';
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

revoke all on function public.admin_assign_b2c_logistics(text, uuid) from public, anon;
revoke all on function public.logistics_b2c_transition(text, text, text, text) from public, anon;
revoke all on function public.logistics_b2b_transition(text, text, text, text) from public, anon;
grant execute on function public.admin_assign_b2c_logistics(text, uuid) to authenticated;
grant execute on function public.logistics_b2c_transition(text, text, text, text) to authenticated;
grant execute on function public.logistics_b2b_transition(text, text, text, text) to authenticated;
