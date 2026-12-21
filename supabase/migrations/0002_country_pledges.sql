-- Phase 1 participation: an interest pledge per person per country, with no money movement.
-- The client never inserts directly: every write goes through pledge_interest(), which validates the
-- payload, normalises the email, enforces one pledge per person per country and rate-limits per IP.
-- The email itself is never stored: only a hash, so a leak of this table reveals no addresses.

create table if not exists country_pledges (
  id            uuid primary key default gen_random_uuid(),
  iso3          char(3) not null,
  email_hash    text not null,                    -- sha256(lower(trim(email)) + pepper), pepper in the function
  display_name  text check (char_length(display_name) between 1 and 80),
  capacity_mw   numeric(10,2) check (capacity_mw is null or (capacity_mw > 0 and capacity_mw <= 100000)),
  locale        text not null default 'ar' check (locale in ('ar','en')),
  note          text check (note is null or char_length(note) <= 500),
  created_at    timestamptz not null default now(),
  unique (iso3, email_hash)                       -- one interest pledge per person per country
);
create index if not exists country_pledges_iso3_idx on country_pledges (iso3);

-- rate limiting: one row per ip hash per hour bucket, so a thousand arrivals cannot flood the table
create table if not exists pledge_rate (
  ip_hash    text not null,
  hour_bucket timestamptz not null,
  hits       integer not null default 0,
  primary key (ip_hash, hour_bucket)
);
alter table pledge_rate enable row level security;   -- no policies: only the security definer function touches it
alter table country_pledges enable row level security;

-- public totals: counts and sums only, no identities
create or replace view country_pledge_totals as
  select iso3, count(*) as backers, coalesce(sum(capacity_mw), 0) as pledged_mw
  from country_pledges group by iso3;
grant select on country_pledge_totals to anon, authenticated;

create or replace function pledge_interest(
  p_iso3        text,
  p_email       text,
  p_name        text default null,
  p_capacity_mw numeric default null,
  p_locale      text default 'ar',
  p_note        text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_ip      text := coalesce(current_setting('request.headers', true)::json->>'x-forwarded-for', 'unknown');
  v_ip_hash text;
  v_email_hash text;
  v_hour    timestamptz := date_trunc('hour', now());
  v_hits    integer;
  v_pepper  text := coalesce(current_setting('app.pledge_pepper', true), 'change-me-in-project-settings');
begin
  -- validation, all server side: the client cannot bypass any of it
  if p_iso3 is null or p_iso3 !~ '^[A-Z]{3}$' then
    return jsonb_build_object('ok', false, 'error', 'invalid_country');
  end if;
  if p_email is null or p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(p_email) > 254 then
    return jsonb_build_object('ok', false, 'error', 'invalid_email');
  end if;
  if p_locale not in ('ar','en') then p_locale := 'ar'; end if;
  if p_note is not null and char_length(p_note) > 500 then
    return jsonb_build_object('ok', false, 'error', 'note_too_long');
  end if;

  -- rate limit: 5 pledges per ip per hour
  v_ip_hash := encode(digest(v_ip, 'sha256'), 'hex');
  insert into pledge_rate (ip_hash, hour_bucket, hits) values (v_ip_hash, v_hour, 1)
  on conflict (ip_hash, hour_bucket) do update set hits = pledge_rate.hits + 1
  returning hits into v_hits;
  if v_hits > 5 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;

  v_email_hash := encode(digest(lower(trim(p_email)) || v_pepper, 'sha256'), 'hex');
  insert into country_pledges (iso3, email_hash, display_name, capacity_mw, locale, note)
  values (upper(p_iso3), v_email_hash, nullif(trim(p_name), ''), p_capacity_mw, p_locale, nullif(trim(p_note), ''))
  on conflict (iso3, email_hash) do update set
    display_name = coalesce(excluded.display_name, country_pledges.display_name),
    capacity_mw  = coalesce(excluded.capacity_mw, country_pledges.capacity_mw),
    note         = coalesce(excluded.note, country_pledges.note);

  return jsonb_build_object('ok', true, 'iso3', upper(p_iso3));
end $$;

revoke all on function pledge_interest(text, text, text, numeric, text, text) from public;
grant execute on function pledge_interest(text, text, text, numeric, text, text) to anon, authenticated;
