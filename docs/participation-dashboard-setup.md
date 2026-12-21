# Participation setup, dashboard only, no terminal

Everything here is done on the Supabase website with a mouse. Four parts: one SQL file to run, one
function file to paste, three secrets to enter, and a test. Nothing in the SQL file needs editing.

## Part 1 - run the database file

1. Open the project at supabase.com and wait until it says the project is ready.
2. In the left menu, open **SQL Editor**.
3. Press **New query**.
4. Open `supabase/combined-setup.sql` from this repository, copy all of it, and paste it into the
   editor. It is one file containing the whole database.
5. Press **Run** and wait for it to finish. The last line should say "Success. No rows returned".
6. If anything turns red, stop and send me the red text. Do not run it again on top of a partial run
   until I have seen it.

## Part 2 - paste the function

1. In the left menu, open **Edge Functions**.
2. Press **Deploy a new function** and choose **Via editor**.
3. Name it exactly `pledge`.
4. Delete whatever code is in the editor, then paste all of `supabase/functions/pledge/index.ts`.
5. Press **Deploy**. Wait until it says the function is deployed.
6. Open the function's settings and turn **Verify JWT** off. The function does its own validation and
   is called without a signed-in user; leaving JWT on makes every submission fail.

## Part 3 - enter the three secrets

This is the only screen where the secret key is typed. It is not typed anywhere else, and it is never
sent to anyone.

1. Still in **Edge Functions**, open **Secrets** (Project Settings, Edge Functions, Secrets on some
   layouts).
2. Add a secret named exactly `SUPABASE_URL`. Value: the project URL, `https://<ref>.supabase.co`.
3. Add a secret named exactly `SUPABASE_SECRET_KEY`. Value: the `sb_secret_...` key from **Project
   Settings, API Keys**. This is the only place it is used.
4. Add a secret named exactly `PLEDGE_PEPPER`. Value: a long random string of at least 32 characters.
   Anything long and unguessable; it is only used to hash email addresses, so it never needs to be
   remembered or shared.
5. Press **Save** after each one.

## Part 4 - what to send back

Only two values, both public by design:

- the **Project URL**, from **Project Settings, Data API** (or the Connect dialog);
- the **publishable key**, `sb_publishable_...`, from **Project Settings, API Keys**.

Do not send the secret key or the pepper. They stay in the secrets screen.

## Which steps use the secret key

Only Part 3, step 3. Nothing else in this whole setup uses it: the SQL file does not contain it, the
function file does not contain it, and the website never sees it.

## After that

I run the six proofs and the load test in `docs/participation-test-plan.md` against the live function
and report the results. Until those pass, the page stays closed and says so.
