// SECRETS THIS FILE READS, exactly three, all set on the Edge Functions secrets screen:
//   SUPABASE_URL          the project URL, https://<ref>.supabase.co
//   SUPABASE_SECRET_KEY   the sb_secret_... key. Never sent to a browser.
//   PLEDGE_PEPPER         a long random string, at least 32 characters. Used to hash emails.
// With any of the three missing the function refuses every request and stores nothing.
//
// The only path that can write a pledge. The service role key lives here, in the function's own
// secrets, and never reaches the browser: the client posts {country, email} to this URL and gets back
// {ok:true} or a refusal. If the secrets are missing the function refuses everything and says so.
//
// Deploy:  supabase functions deploy pledge --no-verify-jwt
// Secrets: supabase secrets set PLEDGE_PEPPER=<long random> \
//            SUPABASE_URL=<project url> SUPABASE_SECRET_KEY=<sb_secret_... key>
//
// Supabase renamed its keys in December 2026. The browser holds the publishable key; this function
// holds the secret key, which replaces the old service_role key and is never sent to a client.
//
// This file is not wired into the site until the project exists and Ahmed has agreed to it.

// deno-lint-ignore-file no-explicit-any
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type',
  'access-control-allow-methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } })

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input))
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('')
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ ok: false, error: 'method' }, 405)

  // fail closed: no secrets, no pledges. There is no fallback value anywhere in this file.
  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SECRET_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const pepper = Deno.env.get('PLEDGE_PEPPER')
  if (!url || !serviceKey || !pepper || pepper.length < 32) {
    return json({ ok: false, error: 'not_configured' }, 503)
  }

  let body: any
  try {
    body = await req.json()
  } catch {
    return json({ ok: false, error: 'bad_json' }, 400)
  }

  const country = String(body?.country ?? '').toUpperCase().trim()
  const email = String(body?.email ?? '').trim().toLowerCase()
  if (!/^[A-Z]{3}$/.test(country)) return json({ ok: false, error: 'invalid_country' }, 400)
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) {
    return json({ ok: false, error: 'invalid_email' }, 400)
  }

  // the address the platform saw, and a coarser network key so a hall behind one NAT does not lock
  // itself out; a forwarded-for header is used only as a secondary key, never as the primary one
  const connecting = req.headers.get('x-real-ip') ?? req.headers.get('cf-connecting-ip') ?? 'unknown'
  const forwarded = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || connecting
  const addressHash = await sha256Hex(pepper + ':addr:' + connecting)
  const networkHash = await sha256Hex(pepper + ':net:' + forwarded.split('.').slice(0, 2).join('.'))

  // the email never reaches the database: only its hash does
  const emailHash = await sha256Hex(pepper + ':email:' + email)

  const rpc = await fetch(`${url}/rest/v1/rpc/pledge_interest`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      apikey: serviceKey,
      authorization: `Bearer ${serviceKey}`,
    },
    body: JSON.stringify({
      p_iso3: country,
      p_email_hash: emailHash,
      p_address_hash: addressHash,
      p_network_hash: networkHash,
    }),
  })

  if (!rpc.ok) return json({ ok: false, error: 'upstream' }, 502)
  const result = await rpc.json()
  return json(result, result?.ok ? 200 : 429)
})
