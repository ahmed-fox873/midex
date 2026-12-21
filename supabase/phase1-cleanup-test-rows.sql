-- Removes every test row created during the proofs and the load test, and nothing else.
-- Paste into the Supabase SQL Editor and press Run. One statement. Safe to run more than once.
-- TUV holds only load-test rows. MAR holds only the single end-to-end row (3 MW) submitted through
-- the deployed form on 21 December. A real pledge is not touched by this statement.

delete from public.pledges
where iso3 = 'TUV'
   or (iso3 = 'MAR' and capacity_mw = 3 and created_at >= '2026-12-21T00:00:00Z');
