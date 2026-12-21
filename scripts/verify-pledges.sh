#!/usr/bin/env bash
# The six proofs for phase 1 pledges, run against the live project.
# Usage: SUPABASE_URL=https://<ref>.supabase.co PUBLISHABLE_KEY=sb_publishable_... ./scripts/verify-pledges.sh
# The key is read from the environment and never written to a file or the repo.
set -u
: "${SUPABASE_URL:?set SUPABASE_URL}"
: "${PUBLISHABLE_KEY:?set PUBLISHABLE_KEY}"
H=(-H "apikey: $PUBLISHABLE_KEY" -H "authorization: Bearer $PUBLISHABLE_KEY" -H 'content-type: application/json')
EMAIL="proof-$(date +%s)@example.invalid"
HASH=$(printf 'a%.0s' {1..64})
pass=0; fail=0
say() { printf '%-58s %s\n' "$1" "$2"; case "$2" in PASS*) pass=$((pass+1));; FAIL*) fail=$((fail+1));; esac }

code=$(curl -s -o /tmp/p1.out -w '%{http_code}' "$SUPABASE_URL/rest/v1/pledges?select=*" "${H[@]}")
# a refusal (401/403) is the correct answer here; an empty 200 is also acceptable
if [ "$code" = "401" ] || [ "$code" = "403" ] || { [ "$code" = "200" ] && [ "$(cat /tmp/p1.out)" = "[]" ]; }; then
  say "1. cannot read identities" "PASS ($code: $(head -c 90 /tmp/p1.out))"
else say "1. cannot read identities" "FAIL ($code: $(head -c 120 /tmp/p1.out))"; fi

code=$(curl -s -o /tmp/p2.out -w '%{http_code}' -X PATCH "$SUPABASE_URL/rest/v1/pledges?iso3=eq.EGY" "${H[@]}" -d '{"iso3":"EGY"}')
if [ "$code" != "200" ] && [ "$code" != "204" ]; then say "2. cannot update a pledge" "PASS ($code)"; else say "2. cannot update a pledge" "FAIL ($code)"; fi

code=$(curl -s -o /tmp/p3.out -w '%{http_code}' -X DELETE "$SUPABASE_URL/rest/v1/pledges?iso3=eq.EGY" "${H[@]}")
if [ "$code" != "200" ] && [ "$code" != "204" ]; then say "3. cannot delete a pledge" "PASS ($code)"; else say "3. cannot delete a pledge" "FAIL ($code)"; fi

code=$(curl -s -o /tmp/p4.out -w '%{http_code}' -X POST "$SUPABASE_URL/rest/v1/pledges" "${H[@]}" -d "{\"iso3\":\"EGY\",\"email\":\"$EMAIL\"}")
if [ "$code" = "201" ] || [ "$code" = "204" ]; then say "4. a valid pledge is accepted" "PASS ($code)"; else say "4. a valid pledge is accepted" "FAIL ($code: $(head -c 160 /tmp/p4.out))"; fi

before=$(curl -s "$SUPABASE_URL/rest/v1/pledge_totals?iso3=eq.EGY&select=backers" "${H[@]}" | tr -d '[]{}' | sed 's/.*"backers"://')
code=$(curl -s -o /tmp/p5.out -w '%{http_code}' -X POST "$SUPABASE_URL/rest/v1/pledges" "${H[@]}" -d "{\"iso3\":\"EGY\",\"email\":\"$EMAIL\"}")
after=$(curl -s "$SUPABASE_URL/rest/v1/pledge_totals?iso3=eq.EGY&select=backers" "${H[@]}" | tr -d '[]{}' | sed 's/.*"backers"://')
if [ "$before" = "$after" ]; then say "5. the same pledge again changes nothing" "PASS (backers $before -> $after, http $code)"; else say "5. the same pledge again changes nothing" "FAIL (backers $before -> $after, http $code)"; fi

code=$(curl -s -o /tmp/p6.out -w '%{http_code}' -X POST "$SUPABASE_URL/rest/v1/pledges" "${H[@]}" -d '{"iso3":"EGYPT","email":"not-an-email"}')
if [ "$code" = "400" ] || [ "$code" = "409" ]; then say "6. a malformed pledge is refused" "PASS ($code)"; else say "6. a malformed pledge is refused" "FAIL ($code: $(head -c 160 /tmp/p6.out))"; fi

code=$(curl -s -o /tmp/p7.out -w '%{http_code}' "$SUPABASE_URL/rest/v1/pledge_totals?select=*" "${H[@]}")
if [ "$code" = "200" ]; then
  if grep -q 'email\|iso3.*@' /tmp/p7.out; then say "7. totals are counts only" "FAIL (identity in payload)"; else say "7. totals are counts only" "PASS ($(head -c 120 /tmp/p7.out))"; fi
else say "7. totals are counts only" "FAIL ($code)"; fi

echo
echo "passed $pass, failed $fail"
[ "$fail" -eq 0 ] || exit 1
