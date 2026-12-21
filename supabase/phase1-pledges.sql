-- Midex Renewable Energy - phase 1 pledges. ONE file, ONE paste, no secrets for you to enter.
-- Supabase dashboard: SQL Editor -> New query -> paste -> Run. Nothing needs editing. Safe to run twice.
--
-- What it does: creates a pledges table that accepts one interest pledge per person per country, and a
-- totals view that returns counts only. The email is hashed inside the database by a trigger, using a
-- pepper that is generated here and never leaves the database, so the stored row has no address in it
-- and the hash cannot be reversed by testing guesses from outside.
--
-- What it does not do: there is no rate limiting, so a scripted attacker could add junk rows (they
-- could not read anything back, and they could not overwrite an existing pledge). There is no
-- server-side form validation beyond the column constraints below.

create extension if not exists "pgcrypto";

-- the pepper: one row, generated on the database, readable by nobody through the API
create table if not exists public.pledge_secret (
  id     int primary key default 1 check (id = 1),
  pepper text not null
);
insert into public.pledge_secret (id, pepper)
values (1, encode(gen_random_bytes(32), 'hex'))
on conflict (id) do nothing;
alter table public.pledge_secret enable row level security;
revoke all on public.pledge_secret from anon, authenticated;

create table if not exists public.pledges (
  id           uuid primary key default gen_random_uuid(),
  iso3         char(3) not null check (iso3 in (
    'ABW',
    'AFG',
    'AGO',
    'ALB',
    'AND',
    'ARE',
    'ARG',
    'ARM',
    'ASM',
    'ATG',
    'AUS',
    'AUT',
    'AZE',
    'BDI',
    'BEL',
    'BEN',
    'BFA',
    'BGD',
    'BGR',
    'BHR',
    'BHS',
    'BIH',
    'BLR',
    'BLZ',
    'BMU',
    'BOL',
    'BRA',
    'BRB',
    'BRN',
    'BTN',
    'BWA',
    'CAF',
    'CAN',
    'CHE',
    'CHI',
    'CHL',
    'CHN',
    'CIV',
    'CMR',
    'COD',
    'COG',
    'COL',
    'COM',
    'CPV',
    'CRI',
    'CUB',
    'CUW',
    'CYM',
    'CYP',
    'CZE',
    'DEU',
    'DJI',
    'DMA',
    'DNK',
    'DOM',
    'DZA',
    'ECU',
    'EGY',
    'ERI',
    'ESP',
    'EST',
    'ETH',
    'FIN',
    'FJI',
    'FRA',
    'FRO',
    'FSM',
    'GAB',
    'GBR',
    'GEO',
    'GHA',
    'GIB',
    'GIN',
    'GMB',
    'GNB',
    'GNQ',
    'GRC',
    'GRD',
    'GRL',
    'GTM',
    'GUM',
    'GUY',
    'HKG',
    'HND',
    'HRV',
    'HTI',
    'HUN',
    'IDN',
    'IMN',
    'IND',
    'IRL',
    'IRN',
    'IRQ',
    'ISL',
    'ITA',
    'JAM',
    'JOR',
    'JPN',
    'KAZ',
    'KEN',
    'KGZ',
    'KHM',
    'KIR',
    'KNA',
    'KOR',
    'KWT',
    'LAO',
    'LBN',
    'LBR',
    'LBY',
    'LCA',
    'LIE',
    'LKA',
    'LSO',
    'LTU',
    'LUX',
    'LVA',
    'MAC',
    'MAF',
    'MAR',
    'MCO',
    'MDA',
    'MDG',
    'MDV',
    'MEX',
    'MHL',
    'MKD',
    'MLI',
    'MLT',
    'MMR',
    'MNE',
    'MNG',
    'MNP',
    'MOZ',
    'MRT',
    'MUS',
    'MWI',
    'MYS',
    'NAM',
    'NCL',
    'NER',
    'NGA',
    'NIC',
    'NLD',
    'NOR',
    'NPL',
    'NRU',
    'NZL',
    'OMN',
    'PAK',
    'PAN',
    'PER',
    'PHL',
    'PLW',
    'PNG',
    'POL',
    'PRI',
    'PRK',
    'PRT',
    'PRY',
    'PSE',
    'PYF',
    'QAT',
    'ROU',
    'RUS',
    'RWA',
    'SAU',
    'SDN',
    'SEN',
    'SGP',
    'SLB',
    'SLE',
    'SLV',
    'SMR',
    'SOM',
    'SRB',
    'SSD',
    'STP',
    'SUR',
    'SVK',
    'SVN',
    'SWE',
    'SWZ',
    'SXM',
    'SYC',
    'SYR',
    'TCA',
    'TCD',
    'TGO',
    'THA',
    'TJK',
    'TKM',
    'TLS',
    'TON',
    'TTO',
    'TUN',
    'TUR',
    'TUV',
    'TZA',
    'UGA',
    'UKR',
    'URY',
    'USA',
    'UZB',
    'VCT',
    'VEN',
    'VGB',
    'VIR',
    'VNM',
    'VUT',
    'WSM',
    'XKX',
    'YEM',
    'ZAF',
    'ZMB',
    'ZWE'
  )),
  email        text,                        -- written by the client, emptied by the trigger below
  email_hash   text check (email_hash ~ '^[0-9a-f]{64}$'),
  capacity_mw  numeric(10,2) check (capacity_mw is null or (capacity_mw > 0 and capacity_mw <= 100000)),
  created_at   timestamptz not null default now(),
  unique (iso3, email_hash)                 -- one pledge per person per country; a repeat changes nothing
);
create index if not exists pledges_iso3_idx on public.pledges (iso3);

-- hash the address on the way in and keep nothing else about the person
create or replace function public.pledge_hash_email() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_pepper text;
begin
  if new.email is null or new.email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(new.email) > 254 then
    raise exception 'invalid email';
  end if;
  select pepper into v_pepper from public.pledge_secret where id = 1;
  if v_pepper is null then
    raise exception 'no pepper configured';
  end if;
  new.email_hash := encode(digest(lower(trim(new.email)) || v_pepper, 'sha256'), 'hex');
  new.email := null;
  return new;
end $$;

drop trigger if exists pledges_hash_email on public.pledges;
create trigger pledges_hash_email before insert on public.pledges
  for each row execute function public.pledge_hash_email();

alter table public.pledges enable row level security;

-- exactly one policy: the public key may add a row. No select, no update, no delete, so nobody can read
-- identities, change someone else's pledge, or erase the record.
drop policy if exists pledges_insert_public on public.pledges;
create policy pledges_insert_public on public.pledges
  for insert to anon, authenticated
  with check (true);

revoke all on public.pledges from anon, authenticated;
grant insert on public.pledges to anon, authenticated;

-- totals only: country, how many people, how much capacity they said they would back. No identities.
create or replace view public.pledge_totals as
  select iso3,
         count(*)::int as backers,
         coalesce(sum(capacity_mw), 0)::numeric(14,2) as pledged_mw
  from public.pledges
  group by iso3;
grant select on public.pledge_totals to anon, authenticated;
