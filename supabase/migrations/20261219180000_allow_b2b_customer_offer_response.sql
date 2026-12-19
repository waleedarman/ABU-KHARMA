-- Allow B2B owners to accept / reject / request revision on a sent offer.
-- Previously any offers JSON change raised "customers cannot modify commercial offers".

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
    'cancelled',
    'rejected'
  ];
  partner text;
  offer_response boolean := false;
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

  -- Owner responding to a sent offer may mark offers accepted/rejected/revision
  -- and write the resulting agreement metadata.
  offer_response :=
    OLD.user_id = (select auth.uid())
    and OLD.status = 'offer_sent'
    and NEW.status = any (array['awaiting_confirmation', 'rejected', 'revision_requested']);

  if NEW.offers is distinct from OLD.offers and not offer_response then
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
