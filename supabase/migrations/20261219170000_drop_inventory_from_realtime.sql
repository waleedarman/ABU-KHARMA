-- Keep order Realtime for admin only; inventory live updates were flashing the shop.
do $$ begin
  alter publication supabase_realtime drop table public.inventory;
exception
  when undefined_object then null;
  when undefined_table then null;
end $$;
