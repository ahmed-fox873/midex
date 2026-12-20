// Builds the static map assets: projected country paths and a coarse land grid for point queries.
// Everything is precomputed so the map never calls an API from the browser.
import { readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { solarScoreFromGhi, windScore } from './lib/model.mjs'

const ROOT = join(dirname(new URL(import.meta.url).pathname), '..')
const CACHE = join(ROOT, '.cache')
const OUT = join(ROOT, 'public', 'data')

const W = 1000, H = 500
const proj = ([lon, lat]) => [((lon + 180) / 360) * W, ((90 - lat) / 180) * H]

function ringToPath(ring, minDist = 0.6) {
  const pts = []
  let last = null
  for (const c of ring) {
    const p = proj(c)
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= minDist) { pts.push(p); last = p }
  }
  if (pts.length < 3) return ''
  return 'M' + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L') + 'Z'
}

const geo = JSON.parse(readFileSync(join(CACHE, 'naturalearth-110m.json'), 'utf8'))
const scores = JSON.parse(readFileSync(join(OUT, 'scores.json'), 'utf8'))
const countries = JSON.parse(readFileSync(join(OUT, 'countries.json'), 'utf8'))
const nameByIso = new Map(countries.map((c) => [c.iso3, c]))

const shapes = []
for (const f of geo.features) {
  const p = f.properties
  const iso = String([p.ISO_A3, p.ISO_A3_EH, p.ADM0_A3].find((v) => v && v !== '-99') ?? '').toUpperCase()
  if (!iso || iso === 'ATA') continue
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
  let d = ''
  for (const poly of polys) for (const ring of poly) d += ringToPath(ring)
  if (!d) continue
  const s = scores.countries[iso]
  const c = nameByIso.get(iso)
  const type = String(p.TYPE ?? '')
  const sovereign = String(p.SOVEREIGNT ?? '')
  // a sovereign state for ranking purposes: Natural Earth types are inconsistent (Kazakhstan is
  // 'Sovereignty', Israel is 'Disputed', Greenland is 'Country' but belongs to Denmark), so the test is
  // a state-like type AND the sovereign matching the administered territory. Western Sahara is excluded
  // by the territory decision recorded in docs/02.
  const STATE_LIKE = new Set(['Sovereign country', 'Sovereignty', 'Country', 'Disputed'])
  const rankable = STATE_LIKE.has(type) && sovereign === String(p.ADMIN ?? '') && iso !== 'ESH'
  shapes.push({
    iso,
    rankable,
    sovereign,
    name_en: c?.name_en ?? p.ADMIN,
    name_ar: c?.name_ar ?? null,
    d,
    solar: s?.solar?.top_quartile_insolation_kwh_m2_year == null
      ? null
      : Math.round(solarScoreFromGhi(s.solar.top_quartile_insolation_kwh_m2_year / 365.25) * 10) / 10,
    wind: s?.wind?.top_quartile_raw_value == null
      ? null
      : Math.round(windScore(s.wind.top_quartile_raw_value) * 10) / 10,
    solar_cells: s?.solar?.cells ?? 0,
    solar_insolation: s?.solar?.top_quartile_insolation_kwh_m2_year ?? null,
    wind_50m: s?.wind?.top_quartile_raw_value ?? null,
    solar_cf: s?.solar?.cf_top_quartile ?? null,
    wind_cf: s?.wind?.cf_top_quartile ?? null,
    wind_cells: s?.wind?.cells ?? 0,
  })
}
writeFileSync(join(OUT, 'world.json'), JSON.stringify({
  width: W, height: H,
  meta: {
    source: 'Natural Earth 110m, public domain',
    scores: { method_version: scores.meta.method_version, grid_date: scores.meta.grid_date, generated_at: scores.meta.generated_at },
  },
  shapes,
}))
console.log(`world.json: ${shapes.length} shapes, ${(JSON.stringify(shapes).length / 1024).toFixed(0)} KB`)

// a compact summary so the home page does not download the whole carbon and map datasets
const carbon = JSON.parse(readFileSync(join(OUT, 'carbon.json'), 'utf8'))

// second pass: hydro is attached now that the Ember mix is loaded, and the recommendation is decided here,
// once, so the map and the country page cannot disagree about which technology a place is best for.
for (const s of shapes) {
  s.hydro_share = carbon.countries[s.iso]?.mix?.Hydro ?? null
  s.carbon_intensity = carbon.countries[s.iso]?.intensity ?? null
  s.carbon_year = carbon.countries[s.iso]?.latest_year ?? null
  const solar = s.solar, wind = s.wind
  s.best = solar === null && wind === null ? null : (solar ?? -1) >= (wind ?? -1) ? 'solar' : 'wind'
  s.best_score = s.best === 'solar' ? solar : s.best === 'wind' ? wind : null
}
writeFileSync(join(OUT, 'world.json'), JSON.stringify({
  width: W, height: H,
  meta: {
    source: 'Natural Earth 110m, public domain',
    scores: { method_version: scores.meta.method_version, grid_date: scores.meta.grid_date, generated_at: scores.meta.generated_at },
  },
  shapes,
}))
const rank = (tech) => shapes
  .filter((s) => s.rankable && (tech === 'solar' ? s.solar_cells : s.wind_cells) >= 16 && (tech === 'solar' ? s.solar : s.wind) !== null)
  .sort((a, b) => {
    const av = tech === 'solar' ? a.solar : a.wind
    const bv = tech === 'solar' ? b.solar : b.wind
    if (bv !== av) return bv - av
    // equal scores are ordered by the resource behind them, so a tie is still a ranking
    return tech === 'solar'
      ? (b.solar_insolation ?? 0) - (a.solar_insolation ?? 0)
      : (b.wind_50m ?? 0) - (a.wind_50m ?? 0)
  })
  .slice(0, 5)
  .map((s) => ({ iso: s.iso, name_en: s.name_en, name_ar: s.name_ar, score: tech === 'solar' ? s.solar : s.wind, insolation: s.solar_insolation, wind_50m: s.wind_50m ?? null }))
const def = 'EGY'
const defaultShape = shapes.find((s) => s.iso === def)
const defaultScore = scores.countries[def]
writeFileSync(join(OUT, 'summary.json'), JSON.stringify({
  meta: { generated_at: scores.meta.generated_at, method_version: scores.meta.method_version, grid_date: scores.meta.grid_date, carbon_source: carbon.meta.source, carbon_fetched_at: carbon.meta.fetched_at },
  default: {
    iso: def,
    name_en: defaultShape?.name_en ?? 'Egypt',
    name_ar: defaultShape?.name_ar ?? 'مصر',
    solar_insolation: defaultScore?.solar?.top_quartile_insolation_kwh_m2_year ?? null,
    solar_daily: defaultScore?.solar?.top_quartile_raw_value ?? null,
    wind_50m: defaultScore?.wind?.top_quartile_raw_value ?? null,
    solar_cf: defaultScore?.solar?.cf_top_quartile ?? null,
    solar_score: defaultScore?.solar?.best_quartile_score ?? null,
    wind_score: defaultScore?.wind?.best_quartile_score ?? null,
    solar_cells: defaultScore?.solar?.cells ?? 0,
    wind_cells: defaultScore?.wind?.cells ?? 0,
    solar_confidence: defaultScore?.solar?.confidence ?? null,
    wind_confidence: defaultScore?.wind?.confidence ?? null,
    carbon_intensity: carbon.countries[def]?.intensity ?? null,
    carbon_year: carbon.countries[def]?.latest_year ?? null,
  },
  top: { solar: rank('solar'), wind: rank('wind') },
}))
console.log('summary.json written')

// coarse land grid for point queries: average the 1 degree solar cells into 2 degree bins,
// and attach the nearest wind value from the cached 0.5 degree grid
const solarBins = new Map()
const windBins = new Map()
import { readdirSync } from 'node:fs'
for (const file of readdirSync(CACHE)) {
  if (file.startsWith('nasa-sw-')) {
    const j = JSON.parse(readFileSync(join(CACHE, file), 'utf8'))
    for (const feat of j.features ?? []) {
      const [lon, lat] = feat.geometry.coordinates
      const v = feat.properties.parameter.ALLSKY_SFC_SW_DWN?.ANN
      if (!(typeof v === 'number' && v > -900)) continue
      const key = `${Math.floor(lon / 2) * 2},${Math.floor(lat / 2) * 2}`
      const b = solarBins.get(key) ?? { lon: 0, lat: 0, sum: 0, n: 0 }
      b.lon = Math.floor(lon / 2) * 2 + 1
      b.lat = Math.floor(lat / 2) * 2 + 1
      b.sum += v; b.n++
      solarBins.set(key, b)
    }
  } else if (file.startsWith('nasa-ws50-')) {
    const j = JSON.parse(readFileSync(join(CACHE, file), 'utf8'))
    for (const feat of j.features ?? []) {
      const [lon, lat] = feat.geometry.coordinates
      const v = feat.properties.parameter.WS50M?.ANN
      if (!(typeof v === 'number' && v > -900)) continue
      const key = `${Math.floor(lon / 2) * 2},${Math.floor(lat / 2) * 2}`
      const b = windBins.get(key) ?? { lon: 0, lat: 0, sum: 0, n: 0 }
      const clat = Math.floor(lat / 2) * 2 + 1
      if (clat > 90 || clat < -90) continue
      b.lon = Math.floor(lon / 2) * 2 + 1
      b.lat = clat
      b.sum += v; b.n++
      windBins.set(key, b)
    }
  }
}
const points = []
for (const b of solarBins.values()) {
  if (b.n === 0) continue
  points.push([b.lon, b.lat, Math.round((b.sum / b.n) * 100) / 100, b.n])
}
const windPoints = []
for (const b of windBins.values()) {
  if (b.n === 0) continue
  windPoints.push([b.lon, b.lat, Math.round((b.sum / b.n) * 10) / 10, b.n])
}
// two degree bins, one decimal, fetched lazily: the map itself stays light
const payload = JSON.stringify({
  meta: { source: 'NASA POWER climatology 2001-2025, reanalysis, 2 degree bins', generated_at: new Date().toISOString() },
  solar: points.map(([lon, lat, v, n]) => [lon, lat, Math.round(v * 10) / 10, n]),
  wind: windPoints,
})
writeFileSync(join(OUT, 'points.json'), payload)
console.log(`points.json: ${points.length} solar bins, ${windPoints.length} wind bins, ${(payload.length / 1024).toFixed(0)} KB`)
