-- Enable Realtime so admin B2C/B2B pages can refresh without a full page reload.
alter table public.orders replica identity full;

do $$ begin
  alter publication supabase_realtime add table public.orders;
exception
  when duplicate_object then null;
end $$;

do $$ begin
  if to_regclass('public.commercial_orders') is not null then
    execute 'alter table public.commercial_orders replica identity full';
    begin
      alter publication supabase_realtime add table public.commercial_orders;
    exception
      when duplicate_object then null;
    end;
  end if;
end $$;

do $$ begin
  if to_regclass('public.inventory') is not null then
    begin
      alter publication supabase_realtime add table public.inventory;
    exception
      when duplicate_object then null;
    end;
  end if;
end $$;
