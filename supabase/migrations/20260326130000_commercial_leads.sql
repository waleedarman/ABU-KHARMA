create table if not exists public.commercial_leads (
  id text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  lead_type text not null check (lead_type in ('sample', 'quotation')),
  status text not null default 'eingegangen',
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists commercial_leads_user_idx
  on public.commercial_leads(user_id, lead_type, created_at desc);

alter table public.commercial_leads enable row level security;

drop policy if exists commercial_leads_select on public.commercial_leads;
create policy commercial_leads_select on public.commercial_leads
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists commercial_leads_insert on public.commercial_leads;
create policy commercial_leads_insert on public.commercial_leads
  for insert to authenticated
  with check (user_id = auth.uid() or public.is_admin());

drop policy if exists commercial_leads_update on public.commercial_leads;
create policy commercial_leads_update on public.commercial_leads
  for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());
