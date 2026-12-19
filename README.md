# Midex Renewable Energy

A global platform that shows, for every country, where renewable energy projects are suitable, what they
would cost, what they save in carbon and money, and lets people register interest to share a project's cost.

## Status

Data layer proven against live sources (19 Dec 2026). Suitability model and database schema written.
Application scaffold next.

- `docs/01-data-integration-brief.md`: every source, endpoint, parameter, response shape, limit and coverage
  caveat, with real example values.
- `docs/02-suitability-model.md`: the scoring model, its anchors, the capacity factor model, country
  aggregation, and what it deliberately does not claim.
- `supabase/migrations/0001_init.sql`: Postgres schema with row level security.
- `scripts/probe-sources.mjs`: re-runs the whole proof.
- `data/samples/`: real trimmed responses from the proof run.

## Stack

React + Vite (static build), Netlify hosting and functions, Supabase Postgres with auth, RLS and realtime.
No paid service. No API key needed for any data source.

## Rules the code must keep

1. No invented numbers. Every figure carries its source and its data period. Missing is shown as
   "غير متاح", never as zero and never as an estimate.
2. Secrets never reach the browser. Upstream calls and caching happen in functions, not in the client.
3. Arabic RTL first, English second, both complete.
