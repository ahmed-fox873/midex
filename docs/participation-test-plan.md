# Participation: what is ready, and the exact steps when the project exists

Nothing here needs Ahmed's project. Everything below is written and committed; the only missing pieces
are the project URL, the anon key and the service role key, which stay with him.

## What is in the repo

- `supabase/migrations/0001_init.sql` - the full schema (reference data, profiles, assessments, projects).
- `supabase/migrations/0002_country_pledges.sql` - phase 1 pledges: country, email hash, timestamp only.
  Writes go through `pledge_interest()`, which only the service role may execute; a duplicate is a
  no-op; the totals view returns counts only; rate limits are 3/hour per address and 2000/hour per
  network so a hall on one Wi-Fi does not lock itself out.
- `supabase/functions/pledge/index.ts` - the Edge Function that holds the service role key, validates
  the country and email, hashes the email and the connection address with a pepper from secrets, and
  calls the function. With no secrets configured it refuses everything with `not_configured`.

## Sequence when the credentials arrive

Run these in order and paste the output back; nothing else is required.

```bash
# 1. migrations (either the SQL editor, or the CLI)
supabase link --project-ref <ref>
supabase db push

# 2. the function
supabase functions deploy pledge --no-verify-jwt

# 3. secrets - the service role key is set here and never written to the repo or the build
supabase secrets set PLEDGE_PEPPER="$(openssl rand -hex 32)" \
  SUPABASE_URL="https://<ref>.supabase.co" \
  SUPABASE_SECRET_KEY="<sb_secret_... key>"

# 4. the client needs only the function URL, which is public
#    VITE_PLEDGE_ENDPOINT=https://<ref>.supabase.co/functions/v1/pledge
#    VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (sb_publishable_...) only
```

## The six proofs, as commands

```bash
PROJECT=https://<ref>.supabase.co
ANON=<publishable key, sb_publishable_...>
FN=$PROJECT/functions/v1/pledge

# 1. the pledge function is not callable with the anon key -> expect 404/401, never 200
curl -s -o /dev/null -w '%{http_code}\n' -X POST "$PROJECT/rest/v1/rpc/pledge_interest" \
  -H "apikey: $ANON" -H "authorization: Bearer $ANON" -H 'content-type: application/json' \
  -d '{"p_iso3":"EGY","p_email_hash":"'$(printf 'a%.0s' {1..64})'","p_address_hash":"x","p_network_hash":"y"}'

# 2. the anon key cannot read identities -> expect an empty array or a 401, never a row with email_hash
curl -s "$PROJECT/rest/v1/country_pledges?select=*" -H "apikey: $ANON" -H "authorization: Bearer $ANON"

# 3. the anon key cannot insert -> expect 401/403
curl -s -o /dev/null -w '%{http_code}\n' -X POST "$PROJECT/rest/v1/country_pledges" \
  -H "apikey: $ANON" -H "authorization: Bearer $ANON" -H 'content-type: application/json' \
  -d '{"iso3":"EGY","email_hash":"'$(printf 'a%.0s' {1..64})'"}'

# 4. the totals view returns counts only -> expect [{"iso3":"...","backers":N}]
curl -s "$PROJECT/rest/v1/country_pledge_totals?select=*" -H "apikey: $ANON" -H "authorization: Bearer $ANON"

# 5. the function accepts a real submission, and the same submission again changes nothing
curl -s -X POST "$FN" -H 'content-type: application/json' -d '{"country":"EGY","email":"test@example.com"}'
curl -s -X POST "$FN" -H 'content-type: application/json' -d '{"country":"EGY","email":"test@example.com"}'
#    then confirm the row count for EGY did not increase on the second call

# 6. the function refuses a malformed payload
curl -s -X POST "$FN" -H 'content-type: application/json' -d '{"country":"Egypt","email":"nope"}'
```

## Load test, before it is shown to anyone

```bash
# 200 concurrent submissions from distinct addresses, then 2000, and record the refusal rate
seq 1 200 | xargs -P 50 -I{} curl -s -o /dev/null -w '%{http_code}\n' -X POST "$FN" \
  -H 'content-type: application/json' -d '{"country":"EGY","email":"load{}@example.com"}' | sort | uniq -c
```

Report the status-code mix and the p95 latency. Until that has run, the design is not described as
scaled or as secure: it is a design that has passed a review.

## What only Ahmed can do, in one message

Two steps need his account and cannot be done from here:

1. **Create the project.** supabase.com, New project, note the database password, choose the region
   nearest Egypt (eu-central-1 or similar). The Project URL is under Settings -> Data API, or in the
   Connect dialog; it is not on the API keys page.
2. **Log the CLI in once and hand over the two public values.** `supabase login` opens a browser and
   needs his session; `supabase link --project-ref <ref>` binds the repo to the project; `supabase
   functions deploy pledge --no-verify-jwt` and `supabase secrets set ...` need that same login.
   If he prefers not to use the CLI, the dashboard can do all three: SQL editor for the two migration
   files, Edge Functions -> Deploy via the dashboard for the function code, and Project Settings ->
   Edge Functions -> Secrets for the pepper, the URL and the secret key.

What he sends back: the Project URL and the publishable key. The secret key goes only into the
Supabase secrets, never to me, the repo or the build.
