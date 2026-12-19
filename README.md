# Midex Renewable Energy

A global platform that shows, for every country, where renewable energy projects are suitable, what they
would cost, what they save in carbon and money, and lets people register interest to share a project's cost.

## Status

Data layer proven against live sources (19 Dec 2026). The site is built and running locally: home, country
pages with computed LCOE, the resource map, the method and sources page, and the participation page. Nothing
is deployed and the database is not connected yet, so participation is inert until Supabase credentials are
supplied.

What is real today: 168 countries scored from the NASA POWER grid, 200 countries with Ember carbon data, 217
countries in the reference list, capacity factors from the published Vestas V112-3.0 MW curve, and LCOE
computed from IRENA 2025 installed costs with the formula checked against IRENA's own published LCOE.

What is not: no deployment, no Supabase project, no payments (phase one moves no money), no land-use or grid
exclusions in the resource screen, and the Global Solar Atlas and Global Wind Atlas layers are not integrated
(see docs/01 for why).

- `docs/01-data-integration-brief.md`: every source, endpoint, parameter, response shape, limit and coverage
  caveat, with real example values.
- `docs/02-suitability-model.md`: the scoring model, its anchors, the capacity factor model, country
  aggregation, and what it deliberately does not claim.
- `supabase/migrations/0001_init.sql`: Postgres schema with row level security.
- `scripts/probe-sources.mjs`: re-runs the whole proof.
- `scripts/precompute.mjs`: builds every static data file, and rebuilds the map assets last so they cannot go stale.
- `scripts/build-map.mjs`: projected country paths and the coarse point grid for the map.
- `scripts/verify-model.mjs`: land-area and antimeridian checks, and the land-average capacity factor check.
- `.env.example`: the two Supabase values. `supabase/migrations/0001_init.sql` is the schema and RLS.
- `data/samples/`: real trimmed responses from the proof run.

## Stack

React + Vite (static build), Netlify hosting and functions, Supabase Postgres with auth, RLS and realtime.
No paid service. No API key needed for any data source.

## Rules the code must keep

1. No invented numbers. Every figure carries its source and its data period. Missing is shown as
   "غير متاح", never as zero and never as an estimate.
2. Secrets never reach the browser. Upstream calls and caching happen in functions, not in the client.
3. Arabic RTL first, English second, both complete.
