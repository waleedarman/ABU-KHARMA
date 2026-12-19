-- Market Intelligence: demo analytics + campaigns (admin-only).
-- Separated from operational orders/inventory — does not alter live stock or sales.

create table if not exists public.mi_demo_daily (
  day date not null,
  city text not null,
  product_id text not null,
  size_id text not null,
  channel text not null check (channel in ('b2c', 'b2b')),
  orders_count int not null default 0 check (orders_count >= 0),
  units int not null default 0 check (units >= 0),
  revenue_cents int not null default 0 check (revenue_cents >= 0),
  new_customers int not null default 0 check (new_customers >= 0),
  returning_customers int not null default 0 check (returning_customers >= 0),
  primary key (day, city, product_id, size_id, channel)
);

create index if not exists mi_demo_daily_day_idx on public.mi_demo_daily (day);
create index if not exists mi_demo_daily_city_idx on public.mi_demo_daily (city, day);

alter table public.mi_demo_daily enable row level security;

drop policy if exists mi_demo_daily_admin on public.mi_demo_daily;
create policy mi_demo_daily_admin
  on public.mi_demo_daily for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create table if not exists public.mi_campaigns (
  id text primary key,
  name text not null,
  platform text not null check (platform in ('instagram', 'tiktok', 'facebook', 'google')),
  influencer text,
  budget_cents int not null default 0 check (budget_cents >= 0),
  discount_code text,
  utm_campaign text,
  starts_on date,
  ends_on date,
  status text not null default 'active'
    check (status in ('draft', 'active', 'paused', 'ended')),
  impressions int not null default 0 check (impressions >= 0),
  clicks int not null default 0 check (clicks >= 0),
  website_visits int not null default 0 check (website_visits >= 0),
  conversions int not null default 0 check (conversions >= 0),
  attributed_revenue_cents int not null default 0 check (attributed_revenue_cents >= 0),
  is_demo boolean not null default true,
  notes text default '',
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists mi_campaigns_status_idx on public.mi_campaigns (status, starts_on desc);

alter table public.mi_campaigns enable row level security;

drop policy if exists mi_campaigns_admin on public.mi_campaigns;
create policy mi_campaigns_admin
  on public.mi_campaigns for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Stable 90-day demo sales (deterministic formulas — not random).
-- Anchor end date: 2026-12-18 so refresh does not reshuffle history.
do $$
declare
  anchor date := date '2026-12-18';
begin
  if (select count(*) from public.mi_demo_daily) > 0 then
    return;
  end if;

  insert into public.mi_demo_daily (
    day, city, product_id, size_id, channel,
    orders_count, units, revenue_cents, new_customers, returning_customers
  )
  select
    (anchor - (89 - d.idx))::date as day,
    c.city,
    s.product_id,
    s.size_id,
    ch.channel,
    greatest(0, (
      round(
        c.weight * s.demand * ch.ch_w
        * (1.0 + 0.18 * sin((d.idx::float + c.city_offset) / 9.0))
        * (1.0 + 0.12 * ((d.idx % 7) - 3) / 3.0)
        * (case when ch.channel = 'b2b' and (d.idx % 5) = 0 then 1.35 else 1.0 end)
      )
    )::int) as orders_count,
    greatest(0, (
      round(
        c.weight * s.demand * ch.ch_w * s.units_per
        * (1.0 + 0.18 * sin((d.idx::float + c.city_offset) / 9.0))
        * (1.0 + 0.12 * ((d.idx % 7) - 3) / 3.0)
        * (case when ch.channel = 'b2b' and (d.idx % 5) = 0 then 1.55 else 1.0 end)
      )
    )::int) as units,
    greatest(0, (
      round(
        c.weight * s.demand * ch.ch_w * s.units_per * s.unit_cents
        * (1.0 + 0.18 * sin((d.idx::float + c.city_offset) / 9.0))
        * (1.0 + 0.12 * ((d.idx % 7) - 3) / 3.0)
        * (case when ch.channel = 'b2b' and (d.idx % 5) = 0 then 1.55 else 1.0 end)
      )
    )::int) as revenue_cents,
    greatest(0, (
      round(
        c.weight * s.demand * ch.ch_w * 0.45
        * (1.0 + 0.1 * sin((d.idx + c.city_offset) / 11.0))
      )
    )::int) as new_customers,
    greatest(0, (
      round(
        c.weight * s.demand * ch.ch_w * 0.55
        * (1.0 + 0.08 * cos((d.idx + c.city_offset) / 13.0))
      )
    )::int) as returning_customers
  from generate_series(0, 89) as d(idx)
  cross join (
    values
      ('berlin', 1.35, 1.0),
      ('hamburg', 1.12, 2.1),
      ('munich', 1.22, 3.2),
      ('frankfurt', 1.05, 4.0),
      ('cologne', 0.98, 5.1),
      ('stuttgart', 0.92, 6.0),
      ('dusseldorf', 0.88, 7.2),
      ('leipzig', 0.78, 8.0)
  ) as c(city, weight, city_offset)
  cross join (
    values
      ('black-seed-oil', '250', 1290, 1.45, 1.2),
      ('black-seed-oil', '100', 790, 0.95, 1.0),
      ('black-seed-oil', '500', 2290, 0.72, 1.0),
      ('gefiltert', '250', 1290, 1.25, 1.15),
      ('ungefiltert', '250', 1290, 1.1, 1.1),
      ('qizha-paste', '200g', 1490, 0.85, 1.0),
      ('gift-set', 'set', 3990, 0.55, 1.0)
  ) as s(product_id, size_id, unit_cents, demand, units_per)
  cross join (
    values
      ('b2c', 1.0),
      ('b2b', 0.42)
  ) as ch(channel, ch_w);
end $$;

-- Demo campaigns (stable IDs). Skip if already seeded.
insert into public.mi_campaigns (
  id, name, platform, influencer, budget_cents, discount_code, utm_campaign,
  starts_on, ends_on, status, impressions, clicks, website_visits, conversions,
  attributed_revenue_cents, is_demo, notes
)
select * from (values
  (
    'CMP-DE-IG-QIZHA',
    'Qizha Launch · Instagram',
    'instagram',
    'Layla Nutrition DE',
    420000,
    'QIZHA15',
    'qizha_ig_autumn',
    date '2026-10-01',
    date '2026-11-15',
    'ended',
    482000,
    18640,
    12480,
    612,
    918000,
    true,
    'Demo tracking — not connected to Meta Ads API.'
  ),
  (
    'CMP-DE-TT-OIL250',
    'Black Seed Oil 250ml · TikTok',
    'tiktok',
    'VitalMitOmar',
    560000,
    'OIL250',
    'oil250_tt_growth',
    date '2026-11-01',
    date '2026-12-20',
    'active',
    910000,
    41200,
    26800,
    1480,
    2146000,
    true,
    'Demo tracking — not connected to TikTok Ads.'
  ),
  (
    'CMP-DE-FB-RETARGET',
    'Retargeting Warm Audience · Facebook',
    'facebook',
    null,
    280000,
    'WELCOME10',
    'fb_retarget_q4',
    date '2026-11-10',
    date '2026-12-31',
    'active',
    320000,
    9800,
    7200,
    410,
    615000,
    true,
    'Demo tracking — not connected to Meta Ads API.'
  ),
  (
    'CMP-DE-GG-SEARCH',
    'Brand + Oil Search · Google',
    'google',
    null,
    640000,
    null,
    'google_brand_oil',
    date '2026-09-15',
    date '2026-12-31',
    'active',
    210000,
    15600,
    14200,
    890,
    1680000,
    true,
    'Demo tracking — not connected to Google Ads API.'
  ),
  (
    'CMP-DE-IG-GIFT',
    'Gift Set Holiday · Instagram',
    'instagram',
    'BerlinFoodDiary',
    310000,
    'GIFTSET',
    'gift_ig_holiday',
    date '2026-11-20',
    date '2026-12-24',
    'paused',
    198000,
    6400,
    4100,
    156,
    248000,
    true,
    'Demo tracking — underperforming vs CAC target.'
  ),
  (
    'CMP-DE-TT-FILTERED',
    'Filtered Oil Awareness · TikTok',
    'tiktok',
    'CleanPantryDE',
    190000,
    'FILTERED',
    'filtered_tt_test',
    date '2026-12-01',
    date '2026-12-31',
    'draft',
    0,
    0,
    0,
    0,
    0,
    true,
    'Draft demo campaign — no spend yet.'
  )
) as v(
  id, name, platform, influencer, budget_cents, discount_code, utm_campaign,
  starts_on, ends_on, status, impressions, clicks, website_visits, conversions,
  attributed_revenue_cents, is_demo, notes
)
where not exists (select 1 from public.mi_campaigns limit 1);
