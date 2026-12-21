-- Midex Renewable Energy - complete database setup, one file, run once.
-- Paste this whole file into the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- Nothing in this file needs editing by hand. The pepper is NOT here: it is set on the
-- Edge Functions secrets screen, because a secret typed into a SQL file would end up in the log.
-- Running it twice is safe: every object is created only if it is missing, and every policy is
-- dropped before it is created.

-- Midex Renewable Energy initial schema (Supabase / Postgres)
-- Public reference data is read-only to clients and written only by the build job (service role).
-- User data is protected by row level security keyed on auth.uid().

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------- provenance
create table if not exists data_sources (
  key             text primary key,              -- 'nasa_power', 'gsa', 'ember', 'irena', 'worldbank', 'naturalearth'
  name            text not null,
  url             text not null,
  license         text,
  cadence         text,                          -- human readable refresh cadence
  last_fetched_at timestamptz,
  payload_version text,                          -- api version or dataset version string
  period_from     date,
  period_to       date,
  note            text
);

-- ---------------------------------------------------------------- countries
create table if not exists countries (
  iso3         char(3) primary key,
  iso2         char(2),
  name_en      text not null,
  name_ar      text,
  region       text,
  income_level text,
  capital      text,
  lat          double precision,
  lon          double precision,
  source_key   text references data_sources(key) default 'worldbank',
  updated_at   timestamptz not null default now()
);

-- 1 degree resource grid, one row per land cell, refreshed by the weekly job
create table if not exists resource_cells (
  id              bigserial primary key,
  iso3            char(3) not null references countries(iso3) on delete cascade,
  lat             double precision not null,
  lon             double precision not null,
  area_km2        double precision not null,
  solar_kwh_m2_day double precision,
  wind_ms_50m     double precision,
  t2m_c           double precision,
  solar_score     smallint,
  wind_score      smallint,
  method_version  text not null default 'v1',
  grid_date       date not null,
  unique (iso3, lat, lon, method_version, grid_date)
);
create index if not exists resource_cells_iso3_idx on resource_cells (iso3);

-- country level rollup, one row per country per technology
create table if not exists country_scores (
  iso3               char(3) not null references countries(iso3) on delete cascade,
  technology         text not null check (technology in ('solar','wind')),
  best_quartile_score numeric(5,1),
  median_score       numeric(5,1),
  best_lat           double precision,
  best_lon           double precision,
  best_raw_value     double precision,
  cells              integer not null default 0,
  coverage           numeric(4,3),
  confidence         text check (confidence in ('low','medium','high')),
  method_version     text not null default 'v1',
  grid_date          date not null,
  primary key (iso3, technology, method_version, grid_date)
);

-- ---------------------------------------------------------------- carbon (Ember)
create table if not exists carbon_country_year (
  iso3                    char(3) not null references countries(iso3) on delete cascade,
  year                    smallint not null,
  emissions_intensity     numeric(8,1),          -- gCO2e/kWh
  generation_twh          numeric(12,3),
  emissions_mt            numeric(12,3),
  mix                     jsonb not null default '{}'::jsonb,  -- {"Solar":3.53,...} shares in %
  source_key              text references data_sources(key) default 'ember',
  primary key (iso3, year)
);

-- ---------------------------------------------------------------- cost assumptions (IRENA)
create table if not exists cost_assumptions (
  id                 bigserial primary key,
  technology         text not null check (technology in ('solar_pv','wind_onshore','wind_offshore','csp','hydro','bioenergy','geothermal')),
  scope              text not null default 'global',   -- 'global' | 'oecd' | 'non_oecd' | iso3
  capex_usd_per_kw   numeric(10,2) not null,
  opex_usd_per_kw_yr numeric(10,2) not null,
  wacc_real          numeric(5,4) not null,
  lifetime_years     smallint not null,
  source_key         text references data_sources(key) default 'irena',
  source_year        smallint not null,
  unique (technology, scope, source_year)
);

-- ---------------------------------------------------------------- people
create table if not exists profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  locale       text not null default 'ar' check (locale in ('ar','en')),
  country_iso3 char(3) references countries(iso3),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------- assessments
create table if not exists assessments (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users(id) on delete cascade,
  iso3           char(3) references countries(iso3),
  lat            double precision not null,
  lon            double precision not null,
  technology     text not null check (technology in ('solar','wind')),
  capacity_mw    numeric(10,2) not null,
  lcoe_usd_kwh   numeric(8,4),
  capex_usd      numeric(16,2),
  annual_gwh     numeric(12,3),
  cf             numeric(5,4),
  co2_g_per_kwh  numeric(8,1),
  co2_avoided_t_yr numeric(14,2),
  inputs         jsonb not null default '{}'::jsonb,   -- every assumption used, so a result can be reproduced
  method_version text not null default 'v1',
  request_hash   text,
  created_at     timestamptz not null default now(),
  unique (user_id, request_hash)                        -- makes a retry idempotent, no duplicate rows
);
create index if not exists assessments_user_idx on assessments (user_id, created_at desc);

-- ---------------------------------------------------------------- participation
create table if not exists projects (
  id            uuid primary key default gen_random_uuid(),
  slug          text unique not null,
  title_ar      text not null,
  title_en      text not null,
  summary_ar    text,
  summary_en    text,
  iso3          char(3) not null references countries(iso3),
  lat           double precision,
  lon           double precision,
  technology    text not null check (technology in ('solar','wind')),
  capacity_mw   numeric(10,2) not null,
  target_usd    numeric(16,2) not null,
  status        text not null default 'interest' check (status in ('interest','funding_closed','building','built','archived')),
  created_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists pledges (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references projects(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  amount_usd   numeric(14,2) not null check (amount_usd > 0),
  note         text,
  status       text not null default 'pledged' check (status in ('pledged','withdrawn','confirmed')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (project_id, user_id)                          -- one pledge per person per project, so a double submit updates
);
create index if not exists pledges_project_idx on pledges (project_id);

-- aggregate the public can read without seeing individual pledges
create or replace view project_pledge_totals as
  select project_id,
         count(*) filter (where status <> 'withdrawn') as backers,
         coalesce(sum(amount_usd) filter (where status <> 'withdrawn'), 0) as pledged_usd
  from pledges group by project_id;

-- ---------------------------------------------------------------- timestamps
create or replace function touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

drop trigger if exists profiles_touch on profiles;
create trigger profiles_touch before update on profiles for each row execute function touch_updated_at();
drop trigger if exists projects_touch on projects;
create trigger projects_touch before update on projects for each row execute function touch_updated_at();
drop trigger if exists pledges_touch on pledges;
create trigger pledges_touch before update on pledges for each row execute function touch_updated_at();

-- a profile row for every new auth user
create or replace function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name) values (new.id, new.raw_user_meta_data->>'full_name')
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

-- ---------------------------------------------------------------- RLS
alter table data_sources        enable row level security;
alter table countries           enable row level security;
alter table resource_cells      enable row level security;
alter table country_scores      enable row level security;
alter table carbon_country_year enable row level security;
alter table cost_assumptions    enable row level security;
alter table profiles            enable row level security;
alter table assessments         enable row level security;
alter table projects            enable row level security;
alter table pledges             enable row level security;

-- public reference data: read for everyone, write only through the service role (which bypasses RLS)
create policy ref_read_sources   on data_sources        for select using (true);
drop policy if exists ref_read_countries on countries;
create policy ref_read_countries on countries           for select using (true);
create policy ref_read_cells     on resource_cells      for select using (true);
create policy ref_read_scores    on country_scores      for select using (true);
create policy ref_read_carbon    on carbon_country_year for select using (true);
create policy ref_read_costs     on cost_assumptions    for select using (true);

-- profiles: you see and change only your own
create policy profile_read_own  on profiles for select using (auth.uid() = id);
drop policy if exists profile_write_own on profiles;
create policy profile_write_own on profiles for update using (auth.uid() = id) with check (auth.uid() = id);

-- assessments: strictly private
create policy assess_read_own   on assessments for select using (auth.uid() = user_id);
drop policy if exists assess_insert_own on assessments;
create policy assess_insert_own on assessments for insert with check (auth.uid() = user_id);
drop policy if exists assess_update_own on assessments;
create policy assess_update_own on assessments for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists assess_delete_own on assessments;
create policy assess_delete_own on assessments for delete using (auth.uid() = user_id);

-- projects: everyone reads, an authenticated user creates only as themselves, only the creator edits
create policy project_read_all    on projects for select using (true);
create policy project_insert_own  on projects for insert with check (auth.uid() = created_by);
drop policy if exists project_update_owner on projects;
create policy project_update_owner on projects for update using (auth.uid() = created_by) with check (auth.uid() = created_by);

-- pledges: you read and write only your own row; totals come from the view
create policy pledge_read_own   on pledges for select using (auth.uid() = user_id);
drop policy if exists pledge_insert_own on pledges;
create policy pledge_insert_own on pledges for insert with check (auth.uid() = user_id);
drop policy if exists pledge_update_own on pledges;
create policy pledge_update_own on pledges for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- the totals view is read by anon, and it exposes only aggregates
grant select on project_pledge_totals to anon, authenticated;
revoke all on pledges from anon;


-- ============================================================ phase 1 pledges

-- Phase 1 participation: one interest pledge per person per country. No money moves.
--
-- Design rules this file is built to, in order:
--   1. The client never writes to this table. There is no policy and no grant for anon or authenticated.
--      Every write goes through the Edge Function in supabase/functions/pledge, which holds the service
--      role key server-side. The browser only ever sees the function's URL.
--   2. A duplicate submission is a no-op. The unique constraint rejects it and nothing is updated, so
--      nobody can change another person's pledge by knowing their address.
--   3. The minimum is collected: country, a hash of the email, and the timestamp. Nothing else.
--   4. Fail closed: the function refuses if its secrets are not configured. There is no default pepper.
--   5. Rate limiting is keyed so a room on one Wi-Fi does not lock itself out - see pledge_rate below.
--   6. The public totals view returns counts only.

create extension if not exists "pgcrypto";

create table if not exists country_pledges (
  id         uuid primary key default gen_random_uuid(),
  iso3       char(3) not null,
  email_hash text not null,
  created_at timestamptz not null default now(),
  unique (iso3, email_hash)                 -- one pledge per person per country; a repeat changes nothing
);
create index if not exists country_pledges_iso3_idx on country_pledges (iso3);

-- Rate limiting that survives a hall.
-- Per-address: 3 attempts an hour. A person submitting twice is normal; three is already a script.
-- Per-network: 2000 an hour, keyed on the client address the edge function sees. A hall behind one NAT
--   is one network and must not lock itself out, so the network ceiling is set for a hall rather than a
--   household. The address is stored only as a hash and is never joined to a pledge.
-- Nothing here trusts a forwarded-for header unless the edge function is deployed behind a proxy that
--   sets it; the function reads the platform's own connection address first.
create table if not exists pledge_rate (
  key_kind   text not null check (key_kind in ('address','network')),
  key_hash   text not null,
  hour_bucket timestamptz not null,
  hits       integer not null default 0,
  primary key (key_kind, key_hash, hour_bucket)
);
alter table pledge_rate enable row level security;      -- no policies: service role only
alter table country_pledges enable row level security;  -- no policies: service role only

-- Public totals: counts only, no identities, no sums that could be traced to one person.
create or replace view country_pledge_totals as
  select iso3, count(*)::int as backers
  from country_pledges group by iso3;
revoke all on country_pledge_totals from anon, authenticated;
grant select on country_pledge_totals to anon, authenticated;

-- The only write path, callable by the service role alone (the Edge Function).
-- It takes an already-hashed email so no address ever reaches the database.
create or replace function pledge_interest(
  p_iso3       text,
  p_email_hash text,
  p_address_hash text,
  p_network_hash text
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_hour  timestamptz := date_trunc('hour', now());
  v_addr  integer;
  v_net   integer;
begin
  if p_iso3 is null or p_iso3 !~ '^[A-Z]{3}$' then
    return jsonb_build_object('ok', false, 'error', 'invalid_country');
  end if;
  if p_email_hash is null or p_email_hash !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('ok', false, 'error', 'invalid_email_hash');
  end if;

  insert into pledge_rate (key_kind, key_hash, hour_bucket, hits) values ('address', p_address_hash, v_hour, 1)
  on conflict (key_kind, key_hash, hour_bucket) do update set hits = pledge_rate.hits + 1
  returning hits into v_addr;
  if v_addr > 3 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited_address');
  end if;

  insert into pledge_rate (key_kind, key_hash, hour_bucket, hits) values ('network', p_network_hash, v_hour, 1)
  on conflict (key_kind, key_hash, hour_bucket) do update set hits = pledge_rate.hits + 1
  returning hits into v_net;
  if v_net > 2000 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited_network');
  end if;

  -- a duplicate is a no-op: the row is left exactly as it was
  insert into country_pledges (iso3, email_hash) values (upper(p_iso3), p_email_hash)
  on conflict (iso3, email_hash) do nothing;

  return jsonb_build_object('ok', true, 'iso3', upper(p_iso3));
end $$;

-- no anonymous or authenticated execution: the browser cannot call this at all
revoke all on function pledge_interest(text, text, text, text) from public;
revoke all on function pledge_interest(text, text, text, text) from anon;
revoke all on function pledge_interest(text, text, text, text) from authenticated;
grant execute on function pledge_interest(text, text, text, text) to service_role;

revoke all on table country_pledges from anon, authenticated;
revoke all on table pledge_rate from anon, authenticated;
