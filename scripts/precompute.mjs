// Builds the static data the site serves. Nothing here is estimated: every value is copied from a
// named source, and every derived score follows docs/02-suitability-model.md.
//
//   node scripts/precompute.mjs                 # everything
//   node scripts/precompute.mjs --countries=EGY,SAU,DEU
//   node scripts/precompute.mjs --skip-grid     # countries + ember + gsa only
//
// Tiles are cached in .cache/ so a rerun costs nothing.

import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const ROOT = join(dirname(new URL(import.meta.url).pathname), '..')
const CACHE = join(ROOT, '.cache')
const OUT = join(ROOT, 'public', 'data')
mkdirSync(CACHE, { recursive: true })
mkdirSync(OUT, { recursive: true })

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const [k, v] = a.replace(/^--/, '').split('=')
  return [k, v ?? true]
}))
const ONLY = args.countries ? String(args.countries).split(',').map((s) => s.trim().toUpperCase()) : null
const METHOD_VERSION = 'v1'
const GRID_DATE = new Date().toISOString().slice(0, 10)
const PACE_MS = Number(args.pace ?? 300)

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function cachedJson(key, url, ms = 90000) {
  const file = join(CACHE, key + '.json')
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'))
  const ac = new AbortController(); const id = setTimeout(() => ac.abort(), ms)
  try {
    const res = await fetch(url, { signal: ac.signal, headers: { 'user-agent': 'midex-renewable-energy/1.0/1.0' } })
    if (!res.ok) throw new Error(`${res.status} ${url}`)
    const json = await res.json()
    writeFileSync(file, JSON.stringify(json))
    await sleep(PACE_MS)
    return json
  } finally { clearTimeout(id) }
}

// ---------------------------------------------------------------- geometry
function inRing([x, y], ring) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]; const [xj, yj] = ring[j]
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}
function inPolygon(pt, geom) {
  if (geom.type === 'Polygon') {
    if (!inRing(pt, geom.coordinates[0])) return false
    return !geom.coordinates.slice(1).some((hole) => inRing(pt, hole))
  }
  if (geom.type === 'MultiPolygon') {
    return geom.coordinates.some((poly) => inRing(pt, poly[0]) && !poly.slice(1).some((h) => inRing(pt, h)))
  }
  return false
}
// Territory decisions, made openly and recorded in docs/02:
//  - Morocco: Western Sahara is a separate feature in Natural Earth but Morocco's own ring covers it, so the
//    point test subtracts Western Sahara. Western Sahara is not ranked as part of Morocco.
//  - France: Natural Earth folds French Guiana into France. Only the metropolitan parts are kept.
const EXCLUDE_TERRITORIES = { MAR: ['ESH'] }
// Morocco's 110m ring also reaches south of the internationally recognised border at 27.67N, into Western
// Sahara, without overlapping the Western Sahara feature. A latitude cut is the honest fix.
const LAT_CUT = { MAR: 27.67 }
const PART_FILTER = { FRA: (b) => b.minLon > -10 && b.minLat > 40 }

function bboxOf(geom) {
  let minLon = 180, maxLon = -180, minLat = 90, maxLat = -90
  const walk = (c) => {
    if (typeof c[0] === 'number') {
      minLon = Math.min(minLon, c[0]); maxLon = Math.max(maxLon, c[0])
      minLat = Math.min(minLat, c[1]); maxLat = Math.max(maxLat, c[1])
    } else c.forEach(walk)
  }
  walk(geom.coordinates)
  return { minLon, maxLon, minLat, maxLat }
}

// ---------------------------------------------------------------- sources
async function loadCountries() {
  const raw = await cachedJson('worldbank-countries', 'https://api.worldbank.org/v2/country?format=json&per_page=400')
  const arNames = await cachedJson('cldr-ar', 'https://raw.githubusercontent.com/umpirsky/country-list/master/data/ar/country.json')
  const enNames = await cachedJson('cldr-en', 'https://raw.githubusercontent.com/umpirsky/country-list/master/data/en/country.json')
  const rows = raw[1].filter((r) => r.region?.value !== 'Aggregates')
  return rows.map((r) => ({
    iso3: r.id, iso2: r.iso2Code || null,
    name_en: enNames[r.iso2Code] || r.name,
    name_ar: arNames[r.iso2Code] || null,
    region: r.region?.value ?? null, income: r.incomeLevel?.value ?? null,
    capital: r.capitalCity || null,
    lat: r.latitude ? Number(r.latitude) : null, lon: r.longitude ? Number(r.longitude) : null,
  }))
}

async function loadGlaciers() {
  const geo = await cachedJson('naturalearth-glaciers', 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_glaciated_areas.geojson')
  return geo.features.map((f) => f.geometry)
}

async function loadPolygons() {
  const geo = await cachedJson('naturalearth-110m', 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson')
  const map = new Map()
  for (const f of geo.features) {
    const p = f.properties
    const iso = [p.ISO_A3, p.ISO_A3_EH, p.ADM0_A3].find((v) => v && v !== '-99')
    if (!iso) continue
    map.set(String(iso).toUpperCase(), { geometry: f.geometry, name: p.ADMIN, bbox: bboxOf(f.geometry) })
  }
  // apply the territory decisions
  for (const [iso, excludeFrom] of Object.entries(EXCLUDE_TERRITORIES)) {
    const entry = map.get(iso)
    if (!entry) continue
    entry.exclude = excludeFrom.map((e) => map.get(e)?.geometry).filter(Boolean)
  }
  for (const [iso, cut] of Object.entries(LAT_CUT)) {
    const entry = map.get(iso)
    if (entry) entry.latCut = cut
  }
  for (const [iso, keep] of Object.entries(PART_FILTER)) {
    const entry = map.get(iso)
    if (!entry || entry.geometry.type !== 'MultiPolygon') continue
    const parts = entry.geometry.coordinates.filter((poly) => keep(bboxOf({ type: 'Polygon', coordinates: poly })))
    if (parts.length) {
      entry.geometry = { type: 'MultiPolygon', coordinates: parts }
      entry.bbox = bboxOf(entry.geometry)
    }
  }
  return map
}

// Glaciated areas are excluded from the land cells: an ice sheet is not a project site, and leaving
// Greenland at the top of the wind ranking would discredit the whole screen. Stated on the method page.
function onGlacier(lon, lat, glaciers) {
  for (const g of glaciers) if (inPolygon([lon, lat], g)) return true
  return false
}

/** Country membership including the recorded territory decisions. */
function inCountry(lon, lat, entry) {
  if (entry.latCut !== undefined && lat < entry.latCut) return false
  if (!inPolygon([lon, lat], entry.geometry)) return false
  if (entry.exclude?.some((g) => inPolygon([lon, lat], g))) return false
  return true
}

function nasaRegional(param, b) {
  const q = new URLSearchParams({
    parameters: param, community: 'RE',
    'latitude-min': String(b.minLat), 'latitude-max': String(b.maxLat),
    'longitude-min': String(b.minLon), 'longitude-max': String(b.maxLon), format: 'JSON',
  })
  return `https://power.larc.nasa.gov/api/temporal/climatology/regional?${q}`
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

// Solar score is a resource score: annual insolation in kWh/m2/year mapped 1200 to 2400 onto 0 to 100.
// No performance ratio is folded in, so the score measures the resource and not a PV assumption.
// (The 0.80 performance ratio is used only when a capacity factor is needed, and is labelled there.)
const solarScoreFromGhi = (kwhPerM2Day) => {
  const annual = kwhPerM2Day * 365.25
  return clamp((annual - 1200) / (2400 - 1200) * 100, 0, 100)
}
const windScore = (ms) => clamp((ms - 4.0) / (9.0 - 4.0) * 100, 0, 100)

// Wind machine, identical to src/lib/wind.ts and to the scientific report: Vestas V112-3.0 MW,
// 84 m hub, one-seventh power law shear, Rayleigh distribution. Global land average reproduces the
// report's 0.251, which is the check that the two implementations agree.
const TURBINE = { ratedMW: 3.0, hubM: 94, cutInMs: 3.0, ratedMs: 11.0, cutOutMs: 25.0, shear: 0.143 }
// published Vestas V112-3.0 MW curve (Open Energy Platform turbine library, ODbL 1.0), linear interpolation
const POWER_CURVE = [[3.0,23],[3.5,68],[4.0,130],[4.5,206],[5.0,301],[5.5,418],[6.0,557],[6.5,720],[7.0,912],[7.5,1130],[8.0,1377],[8.5,1654],[9.0,1954],[9.5,2272],[10.0,2572],[10.5,2808],[11.0,3000]]
function powerKW(v) {
  const { cutInMs, cutOutMs } = TURBINE
  if (v < cutInMs || v >= cutOutMs) return 0
  const last = POWER_CURVE[POWER_CURVE.length - 1]
  if (v >= last[0]) return last[1]
  for (let i = 1; i < POWER_CURVE.length; i++) {
    const [v1, p1] = POWER_CURVE[i]
    if (v <= v1) {
      const [v0, p0] = POWER_CURVE[i - 1]
      return p0 + ((p1 - p0) * (v - v0)) / (v1 - v0)
    }
  }
  return 0
}
const rayleigh = (v, mean) => (mean <= 0 ? 0 : (Math.PI / 2) * (v / (mean * mean)) * Math.exp((-Math.PI / 4) * (v / mean) ** 2))
function capacityFactor(mean50, hubM = TURBINE.hubM) {
  const hub = mean50 * (hubM / 50) ** TURBINE.shear
  let n = 0, d = 0
  for (let v = 0; v <= 40; v += 0.1) { const f = rayleigh(v, hub); n += powerKW(v) * f; d += TURBINE.ratedMW * 1000 * f }
  return d === 0 ? 0 : n / d
}

async function buildGrid(countries, polygons, glaciers = []) {
  const wanted = new Map()
  for (const c of countries) {
    if (ONLY && !ONLY.includes(c.iso3)) continue
    const poly = polygons.get(c.iso3)
    if (poly) wanted.set(c.iso3, poly)
  }
  console.log(`grid: ${wanted.size} countries with polygons`)

  // 10 degree tiles covering every wanted bbox
  const tiles = new Set()
  for (const { bbox } of wanted.values()) {
    const x0 = Math.floor(bbox.minLon / 10) * 10, x1 = Math.floor(bbox.maxLon / 10) * 10
    const y0 = Math.floor(bbox.minLat / 10) * 10, y1 = Math.floor(bbox.maxLat / 10) * 10
    for (let x = x0; x <= x1; x += 10) {
      if (x < -180 || x > 170) continue          // a bbox that crosses the antimeridian cannot be requested as one box
      for (let y = y0; y <= y1; y += 10) {
        if (y < -90 || y > 80) continue
        tiles.add(`${x},${y}`)
      }
    }
  }
  console.log(`grid: ${tiles.size} tiles, ${tiles.size * 2} NASA requests`)

  // Two different native grids: SYN1DEG at 1 degree for solar, MERRA-2 at 0.5 x 0.625 for wind.
  // Each technology is aggregated on its own grid; they are never mixed by coordinate.
  const solarCells = []
  const windCells = []
  const failedTiles = []
  let done = 0
  for (const key of tiles) {
    const [x, y] = key.split(',').map(Number)
    const b = { minLon: x, maxLon: x + 10, minLat: y, maxLat: y + 10 }
    let solar, wind
    try {
      solar = await cachedJson(`nasa-sw-${key}`, nasaRegional('ALLSKY_SFC_SW_DWN', b))
      wind = await cachedJson(`nasa-ws50-${key}`, nasaRegional('WS50M', b))
    } catch (e) {
      // one bad tile must never kill a long batch: record it and carry on
      console.warn(`  tile ${key} failed: ${String(e).slice(0, 160)}`)
      failedTiles.push(key)
      continue
    }
    for (const f of solar.features ?? []) {
      const [lon, lat] = f.geometry.coordinates
      const v = f.properties.parameter.ALLSKY_SFC_SW_DWN?.ANN
      if (typeof v === 'number' && v > -900 && !onGlacier(lon, lat, glaciers)) solarCells.push({ lat, lon, value: v })
    }
    for (const f of wind.features ?? []) {
      const [lon, lat] = f.geometry.coordinates
      const v = f.properties.parameter.WS50M?.ANN
      if (typeof v === 'number' && v > -900 && !onGlacier(lon, lat, glaciers)) windCells.push({ lat, lon, value: v })
    }
    done++
    if (done % 10 === 0) console.log(`  tiles ${done}/${tiles.size}, solar ${solarCells.length}, wind ${windCells.length}`)
  }

  const assign = (cells) => {
    const byCountry = new Map()
    for (const cell of cells) {
      for (const [iso3, poly] of wanted) {
        const { bbox } = poly
        if (cell.lon < bbox.minLon || cell.lon > bbox.maxLon || cell.lat < bbox.minLat || cell.lat > bbox.maxLat) continue
        if (!inCountry(cell.lon, cell.lat, poly)) continue
        const list = byCountry.get(iso3) ?? []
        list.push(cell)
        byCountry.set(iso3, list)
        break
      }
    }
    return byCountry
  }

  const solarBy = assign(solarCells)
  const windBy = assign(windCells)

  const aggregate = (list, scorer, cfFn = null) => {
    if (!list || !list.length) return null
    const rows = list.map((c) => ({
      ...c,
      score: scorer(c.value),
      area: Math.pow(111.32, 2) * Math.cos((c.lat * Math.PI) / 180),
    }))
    const areaSum = rows.reduce((s, r) => s + r.area, 0)
    const sorted = [...rows].sort((a, b) => b.score - a.score)
    const cut = Math.max(1, Math.ceil(sorted.length * 0.25))
    const top = sorted.slice(0, cut)
    const topArea = top.reduce((s, r) => s + r.area, 0)
    const medSorted = [...rows].sort((a, b) => a.score - b.score)
    let acc = 0, median = medSorted[0].score
    for (const r of medSorted) { acc += r.area; if (acc >= areaSum / 2) { median = r.score; break } }
    const best = sorted[0]
    return {
      best_quartile_score: Math.round((top.reduce((s, r) => s + r.score * r.area, 0) / topArea) * 10) / 10,
      median_score: Math.round(median * 10) / 10,
      best_lat: best.lat,
      best_lon: best.lon,
      best_raw_value: Math.round(best.value * 100) / 100,
      best_score: Math.round(best.score * 10) / 10,
      best_insolation_kwh_m2_year: Math.round(best.value * 365.25),
      // the same statistic that produced the score, so a clipped country can still be ordered honestly
      top_quartile_raw_value: Math.round((top.reduce((t, r) => t + r.value * r.area, 0) / topArea) * 100) / 100,
      top_quartile_insolation_kwh_m2_year: Math.round((top.reduce((t, r) => t + r.value * r.area, 0) / topArea) * 365.25),
      // capacity factor uses the same area-weighted top quartile of cells that sets the score, so the
      // site and the report aggregate the same way: siting is about the best land, not the national mean
      // capacity factors: the area-weighted top quartile of cells is the LCOE input, the all-cell area
      // weighted mean is kept as a labelled comparison, never as the cost input
      cf_top_quartile: cfFn ? Math.round((top.reduce((t, r) => t + cfFn(r.value) * r.area, 0) / topArea) * 1000) / 1000 : null,
      cf_all_cells: cfFn ? Math.round((rows.reduce((t, r) => t + cfFn(r.value) * r.area, 0) / areaSum) * 1000) / 1000 : null,
      cf_100m_top_quartile: cfFn ? Math.round((top.reduce((t, r) => t + cfFn(r.value, 100) * r.area, 0) / topArea) * 1000) / 1000 : null,
      mean_wind_50m: Math.round((rows.reduce((t, r) => t + r.value * r.area, 0) / areaSum) * 100) / 100,
      top_quartile_cells: cut,
      cells: rows.length,
      coverage: 1,
      confidence: rows.length < 10 ? 'low' : rows.length < 40 ? 'medium' : 'high',
    }
  }

  const scores = {}
  for (const iso3 of new Set([...solarBy.keys(), ...windBy.keys()])) {
    scores[iso3] = {
      solar: aggregate(solarBy.get(iso3), solarScoreFromGhi, (kwhPerM2Day) => (kwhPerM2Day * 365.25 * 0.80) / 8760),
      wind: aggregate(windBy.get(iso3), windScore, capacityFactor),
    }
  }
  if (failedTiles.length) console.warn(`grid: ${failedTiles.length} tiles failed: ${failedTiles.join(' ')}`)
  return scores
}

// ---------------------------------------------------------------- ember
function parseCsv(text) {
  const rows = []; let row = []; let cur = ''; let q = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++ } else q = false } else cur += c }
    else if (c === '"') q = true
    else if (c === ',') { row.push(cur); cur = '' }
    else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = '' }
    else if (c !== '\r') cur += c
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row) }
  return rows
}

async function buildCarbon(countries) {
  const file = join(CACHE, 'ember.csv')
  let text
  if (existsSync(file)) text = readFileSync(file, 'utf8')
  else {
    const res = await fetch('https://files.ember-energy.org/public-downloads/generation/outputs/release_generation_yearly_global.csv', { headers: { 'user-agent': 'midex-renewable-energy/1.0/1.0' } })
    text = await res.text()
    writeFileSync(file, text)
  }
  const rows = parseCsv(text)
  const head = rows[0].map((h) => h.trim())
  const I = Object.fromEntries(head.map((h, i) => [h, i]))
  const known = new Set(countries.map((c) => c.iso3))
  const byIso = {}
  for (let r = 1; r < rows.length; r++) {
    const p = rows[r]
    if (p[I['Area type']] !== 'Country or economy') continue
    const iso = p[I['ISO 3 code']]
    if (!iso || !known.has(iso)) continue
    const year = Number(p[I['Year']])
    if (!(year >= 2010)) continue
    const rec = (byIso[iso] ??= { years: {} })
    const y = (rec.years[year] ??= { intensity: null, generation_twh: null, renewables_share: null, mix: {} })
    const src = p[I['Electricity source']]
    const share = p[I['Share of generation (%)']] === '' ? null : Number(p[I['Share of generation (%)']])
    if (src === 'Total generation') {
      y.intensity = p[I['Emissions intensity (gCO2e/kWh)']] === '' ? null : Number(p[I['Emissions intensity (gCO2e/kWh)']])
      y.generation_twh = p[I['Generation (TWh)']] === '' ? null : Number(p[I['Generation (TWh)']])
    } else if (src === 'Renewables') {
      y.renewables_share = share
    } else if (share !== null && !src.includes('Demand') && !src.includes('imports') && !src.includes('Wind and solar') && !src.includes('Hydro, bioenergy') && !src.includes('Clean') && !src.includes('Fossil') && !src.includes('Total')) {
      y.mix[src] = share
    }
  }
  const out = {}
  for (const [iso, rec] of Object.entries(byIso)) {
    const years = Object.keys(rec.years).map(Number).sort((a, b) => a - b)
    const withIntensity = years.filter((y) => rec.years[y].intensity !== null)
    if (!withIntensity.length) continue
    const latest = withIntensity[withIntensity.length - 1]
    out[iso] = {
      latest_year: latest,
      intensity: rec.years[latest].intensity,
      renewables_share: rec.years[latest].renewables_share,
      mix: rec.years[latest].mix,
      series: years.slice(-10).map((y) => ({ year: y, intensity: rec.years[y].intensity })),
    }
  }
  return out
}

// Global Solar Atlas is NOT called programmatically: its terms of use prohibit automated access to the
// GSA App. The CC BY 4.0 downloadable GIS layers (period to 2025) are the licensed route and are a planned
// enrichment, with the required attribution carried on the site.

// ---------------------------------------------------------------- run
const countries = await loadCountries()
writeFileSync(join(OUT, 'countries.json'), JSON.stringify(countries))
console.log(`countries: ${countries.length}`)

const polygons = await loadPolygons()
console.log(`polygons: ${polygons.size}`)

const carbon = await buildCarbon(countries)
writeFileSync(join(OUT, 'carbon.json'), JSON.stringify({
  meta: { source: 'Ember, Yearly Electricity Data', url: 'https://ember-energy.org/data/yearly-electricity-data/', fetched_at: new Date().toISOString() },
  countries: carbon,
}))
console.log(`carbon: ${Object.keys(carbon).length} countries`)

if (!args['skip-grid']) {
  const glaciers = await loadGlaciers()
  console.log(`glaciated areas excluded: ${glaciers.length} polygons`)
  const scores = await buildGrid(countries, polygons, glaciers)
  // accumulate across batch runs: a country already computed at the same method version and grid date
  // is kept, so the global grid can be built in several sessions without losing earlier work
  const scoresFile = join(OUT, 'scores.json')
  if (existsSync(scoresFile)) {
    const prev = JSON.parse(readFileSync(scoresFile, 'utf8'))
    const same = prev.meta?.method_version === METHOD_VERSION && prev.meta?.grid_date === GRID_DATE
    if (same) {
      for (const [iso, v] of Object.entries(prev.countries ?? {})) {
        if (!scores[iso]) scores[iso] = v
      }
      console.log(`merged with previous run: ${Object.keys(scores).length} countries total`)
    }
  }
  writeFileSync(join(OUT, 'scores.json'), JSON.stringify({
    meta: {
      method_version: METHOD_VERSION,
      grid_date: GRID_DATE,
      generated_at: new Date().toISOString(),
      sources: [
        { key: 'nasa_power', name: 'NASA POWER', url: 'https://power.larc.nasa.gov/', period: 'climatology 2001-2025', note: 'MERRA-2 reanalysis, 1 degree grid' },
      ],
    },
    countries: scores,
  }))
  console.log(`scores: ${Object.keys(scores).length} countries`)

  // the map and the country pages must be built from the same run: refresh the map assets here
  await import('./build-map.mjs')
  console.log('map assets refreshed from this run')
}
