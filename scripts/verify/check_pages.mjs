// Renders every route in both languages in headless Chrome and fails on the things a reader would
// see: a numeric field that is empty or a placeholder, a NaN or undefined that reached the page, a
// money or energy figure that is zero, and a Latin label on the Arabic side where Arabic exists.
// Usage: node scripts/verify/check_pages.mjs [baseUrl]
import { spawn } from 'node:child_process'

// the build is made for the GitHub Pages path, so the local server must serve it under that
// prefix too: otherwise every asset 404s and the app never mounts
const BASE = process.argv[2] ?? 'http://localhost:4180'
const PORT = 9361
const ROUTES = ['/', '/map', '/methodology', '/participate', '/about', '/figures', '/country/EGY', '/country/MAR', '/country/BHR', '/country/PSE', '/country/NER', '/country/ZAF', '/country/CPV', '/country/notacountry']

// Latin runs that belong on the Arabic page: units, source names, licence names, coordinates.
const LATIN_OK = /^(MW|GW|kWh|MWh|GWh|TWh|km|kV|m\/s|m²|m2|USD|M\$|tCO₂|tCO2|CO₂|CO2|\$|yr|toe|k|bbl|NASA|POWER|IRENA|Ember|IPCC|AR5|AR6|Natural|Earth|OpenStreetMap|OSM|ODbL|AWS|Terrain|World|Bank|Supabase|ISO3|GHI|LCOE|WACC|PPA|PV|CSP|kW|tCO|Global|Solar|Atlas|Wind|turbine|curve|MERRA|SYN1DEG|Vestas|NASA POWER|2001–2025|2025|2024|2014|vs|https?:\/\/\S+)$/i

const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`, '--window-size=390,844', 'about:blank'], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function getJson(p) { for (let i = 0; i < 60; i++) { try { const r = await fetch(`http://127.0.0.1:${PORT}${p}`); if (r.ok) return r.json() } catch {} await sleep(250) } throw new Error('no devtools') }
const target = (await getJson('/json/list')).find((t) => t.type === 'page')
const ws = new WebSocket(target.webSocketDebuggerUrl)
let id = 0
const pending = new Map()
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id) } })
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (r.exceptionDetails) {
    const d = r.exceptionDetails
    throw new Error(`${d.text ?? 'evaluate failed'}: ${d.exception?.description ?? d.exception?.value ?? ''}`.slice(0, 300))
  }
  return r.result?.value
}
await new Promise((r) => ws.addEventListener('open', r))
await send('Page.enable')

const LATIN_SRC = JSON.stringify(LATIN_OK.source)
const SCAN = `(() => {
  const LATIN = new RegExp(${LATIN_SRC}, 'i')
  const out = { numbers: [], latin: [], broken: [], text: document.body.innerText.length, refuses: false }
  const isLatin = (s) => /[A-Za-z]{3,}/.test(s)
  const val = (el) => (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' ? String(el.value ?? '') : (el.textContent || '')).trim()
  for (const el of document.querySelectorAll('.num')) {
    const t = val(el)
    if (!t) out.numbers.push({ text: t, cls: el.className, kind: 'empty' })
    else if (/^(—|-|NaN|undefined|null)$/.test(t)) out.numbers.push({ text: t, cls: el.className, kind: 'placeholder' })
  }
  const body = document.body.innerText
  // a country whose one-degree grid has no cell centre inside it prints a refusal instead of a
  // planner, and a dash there is the correct answer, not a missing number: say so, do not fail it
  out.refuses = /No country-level figure|لا يوجد رقم على مستوى الدولة/.test(body)
  for (const bad of ['NaN', 'undefined', 'null', '[object Object]', 'Infinity']) {
    if (body.includes(bad)) out.broken.push(bad)
  }
  // money and energy figures that came out as zero
  for (const el of document.querySelectorAll('.num')) {
    const t = val(el)
    const prev = (el.parentElement?.previousElementSibling?.textContent || '') + (el.previousElementSibling?.textContent || '')
    if (/^0(\\.0+)?\\s*(M\\$|GWh|tCO|\\$|k bbl|tonnes)/.test(t) || (/^(0(\\.0+)?)$/.test(t) && /M\\$|GWh|tCO|\\$/.test(prev))) out.numbers.push({ text: t, cls: el.className, kind: 'zero' })
  }
  const arabic = document.documentElement.lang === 'ar'
  if (arabic) {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const node = walker.currentNode
      const t = (node.textContent || '').trim()
      if (!t || !isLatin(t)) continue
      const parent = node.parentElement
      if (!parent || parent.closest('script,style,svg,code,noscript,[data-citation]')) continue
      // identifiers and source names are allowed: an ISO3 code, a Latin unit, a cited source
      const words = t.split(/[^A-Za-z0-9]+/).filter((w) => /[A-Za-z]{2,}/.test(w))
      const offending = words.filter((w) => !LATIN.test(w) && !/^[A-Z]{2,3}[0-9]?$/.test(w))
      // the language switch is the one control that must show the other language's own name
      if (parent.tagName === 'BUTTON' && /^(English|العربية)$/.test(t)) continue
      if (offending.length) out.latin.push({ text: t.slice(0, 90), words: offending.slice(0, 4), tag: parent.tagName, cls: parent.className?.toString().slice(0, 60) })
    }
  }
  return out
})()`

// The reader's arithmetic test: take the inputs the page prints and recompute the LCOE it prints.
// If a reader with a calculator gets a different number, the page is wrong however the code got there.
const LCOE_CHECK = `(() => {
  const g = (k) => { const el = document.querySelector('[data-metric="' + k + '"]'); return el ? parseFloat(el.textContent.replace(/[^0-9.\-]/g, '')) : null }
  const capex = g('capex'), opex = g('opex'), cfPct = g('cf'), waccPct = g('wacc'), life = g('life'), shown = g('lcoe')
  if ([capex, opex, cfPct, waccPct, life, shown].some((v) => v === null || Number.isNaN(v))) return { skipped: true }
  const cf = cfPct / 100, wacc = waccPct / 100
  const annuity = (1 - Math.pow(1 + wacc, -life)) / wacc
  const want = (capex + opex * annuity) / (cf * 8760 * annuity) * 1000
  return { capex, opex, cfPct, waccPct, life, shown, want: Math.round(want * 10) / 10, diff: Math.round(Math.abs(want - shown) * 100) / 100 }
})()`

const problems = []
for (const lang of ['ar', 'en']) {
  await send('Page.navigate', { url: `${BASE}/` })
  await sleep(1500)
  await evaluate(`localStorage.setItem('mx.lang', '${lang}')`)
  for (const route of ROUTES) {
    await send('Page.navigate', { url: `${BASE}${route}` })
    await sleep(route.startsWith('/country/') ? 4200 : 2600)
    let scan
    try { scan = await evaluate(SCAN) } catch (e) { problems.push({ route, lang, kind: 'threw', detail: String(e).slice(0, 120) }); continue }
    if (scan.text < 300) problems.push({ route, lang, kind: 'empty-page', detail: `${scan.text} chars` })
    for (const n of scan.numbers) {
      if (scan.refuses && n.kind === 'placeholder') continue
      problems.push({ route, lang, kind: `number-${n.kind}`, detail: `${n.text} (${n.cls})` })
    }
    for (const b of scan.broken) problems.push({ route, lang, kind: 'broken-text', detail: b })
    for (const l of scan.latin) problems.push({ route, lang, kind: 'latin-on-arabic', detail: `${l.words.join(',')} in "${l.text}" <${l.tag}>` })
    if (route.startsWith('/country/')) {
      const lc = await evaluate(LCOE_CHECK).catch(() => null)
      if (lc && !lc.skipped && lc.diff > 0.6) problems.push({ route, lang, kind: 'lcoe-does-not-recompute', detail: `page shows ${lc.shown}, its own inputs give ${lc.want} (capex ${lc.capex}, opex ${lc.opex}, cf ${lc.cfPct}%, wacc ${lc.waccPct}%, life ${lc.life})` })
      if (lc && lc.skipped && !scan.refuses) problems.push({ route, lang, kind: 'lcoe-inputs-missing', detail: 'a printed input or the printed LCOE is missing from the page' })
    }
  }
}

const byKind = new Map()
for (const p of problems) {
  const k = `${p.kind}`
  if (!byKind.has(k)) byKind.set(k, [])
  byKind.get(k).push(p)
}
console.log(`pages checked: ${ROUTES.length} routes x 2 languages = ${ROUTES.length * 2}`)
if (!problems.length) console.log('PASS  no empty, placeholder, zero, broken or Latin-on-Arabic fields')
for (const [kind, list] of byKind) {
  console.log(`FAIL  ${kind}  (${list.length})`)
  for (const p of list.slice(0, 6)) console.log(`        ${p.lang} ${p.route}: ${p.detail}`)
}
ws.close()
chrome.kill('SIGKILL')
process.exit(problems.length ? 1 : 0)
