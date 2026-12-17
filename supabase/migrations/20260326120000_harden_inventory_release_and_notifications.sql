-- Safer stock release for authenticated users (SECURITY DEFINER)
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
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated';
  end if;

  for item in select * from jsonb_array_elements(p_items)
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
    values (pid, sid, qty, 'order_release', 'order', coalesce(p_ref_id, 'release'), auth.uid());
  end loop;

  return true;
end;
$$;

revoke all on function public.release_inventory(jsonb, text) from public, anon;
grant execute on function public.release_inventory(jsonb, text) to authenticated, service_role;

alter table public.game_attempts
  add column if not exists skipped_invite boolean not null default false;

drop policy if exists notifications_insert_own on public.notifications;
create policy notifications_insert_own
  on public.notifications
  for insert
  to authenticated
  with check (user_id = auth.uid() or public.is_admin());
