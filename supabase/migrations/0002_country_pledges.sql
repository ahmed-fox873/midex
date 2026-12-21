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
