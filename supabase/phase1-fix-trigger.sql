-- One-line fix for phase 1 pledges. Paste into the Supabase SQL Editor and press Run.
-- The trigger function set its search_path to public only, so the pgcrypto function it uses to hash
-- the email (which Supabase installs in the extensions schema) could not be found and every insert
-- failed. This replaces the function with the extensions schema on its search path. Nothing else changes.

create or replace function public.pledge_hash_email() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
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
