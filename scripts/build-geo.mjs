// Turns the drawn world paths into a GeoJSON file the interactive map can render.
//
// world.json holds SVG paths in a fixed 1000x500 equirectangular frame, already simplified, already
// carrying the Palestine merge. Inverting that projection gives back lon/lat rings, so the
// interactive map draws exactly the shapes the old SVG drew, with no second source to disagree with.
import { readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'

const ROOT = join(dirname(new URL(import.meta.url).pathname), '..')
const OUT = join(ROOT, 'public', 'data')
const W = 1000, H = 500

const world = JSON.parse(readFileSync(join(OUT, 'world.json'), 'utf8'))

const unproj = (x, y) => [Math.round((x / W) * 360 * 1e4 - 180 * 1e4) / 1e4, Math.round((90 - (y / H) * 180) * 1e4) / 1e4]

function ringsOf(d) {
  const rings = []
  let cur = null
  const re = /([MLZ])([^MLZ]*)/g
  let m
  while ((m = re.exec(d))) {
    const cmd = m[1]
    const nums = (m[2].match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number)
    if (cmd === 'M') {
      cur = []
      rings.push(cur)
    }
    for (let i = 0; i + 1 < nums.length; i += 2) cur.push(unproj(nums[i], nums[i + 1]))
  }
  return rings.filter((r) => r.length >= 4)
}

const SUITABILITY = ['#b91c1c', '#ea580c', '#eab308', '#84cc16', '#16a34a']
const HYDRO = ['#0e2a22', '#155e75', '#0891b2', '#22d3ee']
const TECH = { solar: '#fbbf24', wind: '#2dd4bf', hydro: '#38bdf8' }
const NODATA = '#1b2b25', NEUTRAL = '#1f2a26'
const MIN_CELLS = 16

function shade(t, ramp) {
  const x = Math.max(0, Math.min(1, t)) * (ramp.length - 1)
  const i = Math.min(ramp.length - 2, Math.floor(x))
  const f = x - i
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
  const a = hex(ramp[i]), b = hex(ramp[i + 1])
  const c = a.map((v, k) => Math.round(v + (b[k] - v) * f))
  return `rgb(${c[0]},${c[1]},${c[2]})`
}

function valueOf(s, mode) {
  if (mode === 'solar') return s.solar_cells >= MIN_CELLS ? s.solar : null
  if (mode === 'wind') return s.wind_cells >= MIN_CELLS ? s.wind : null
  if (mode === 'hydro') return s.hydro_share
  if (mode === 'suitability') return s.solar === null && s.wind === null ? null : Math.max(s.solar ?? -1, s.wind ?? -1)
  return s.best_score
}

function fillFor(s, mode) {
  if (!s.rankable && mode !== 'hydro') return NEUTRAL
  if (mode === 'best') {
    // one cell is not a measurement: a country whose winning technology has fewer than sixteen cells
    // is drawn as no data, exactly as the counters refuse to count it. Palestine is wind-first on a
    // single cell, which used to paint it in the wind colour next to amber neighbours.
    if (!s.best) return NODATA
    const cells = s.best === 'solar' ? s.solar_cells : s.best === 'wind' ? s.wind_cells : 0
    return cells >= MIN_CELLS ? TECH[s.best] : NODATA
  }
  const v = valueOf(s, mode)
  if (v === null) return NODATA
  return shade(mode === 'hydro' ? v / 100 : v / 100, mode === 'hydro' ? HYDRO : SUITABILITY)
}

const features = []
for (const s of world.shapes) {
  const rings = ringsOf(s.d)
  if (!rings.length) continue
  features.push({
    type: 'Feature',
    properties: {
      iso: s.iso,
      name_en: s.name_en,
      name_ar: s.name_ar,
      rankable: s.rankable,
      best: s.best,
      best_score: s.best_score,
      solar: s.solar,
      wind: s.wind,
      hydro_share: s.hydro_share,
      solar_cells: s.solar_cells,
      wind_cells: s.wind_cells,
      insolation: s.solar_insolation,
      wind_50m: s.wind_50m ?? null,
      carbon: s.carbon_intensity,
      carbon_year: s.carbon_year,
      c_best: fillFor(s, 'best'),
      c_suit: fillFor(s, 'suitability'),
      c_solar: fillFor(s, 'solar'),
      c_wind: fillFor(s, 'wind'),
      c_hydro: fillFor(s, 'hydro'),
    },
    // each ring is its own polygon: the paths carry islands as separate rings, not as holes
    geometry: { type: 'MultiPolygon', coordinates: rings.map((r) => [r]) },
  })
}

// a ring that is not closed makes an invalid polygon; close them all here rather than at render time
for (const f of features) {
  f.geometry.coordinates = f.geometry.coordinates.map((poly) => poly.map((r) => {
    const a = r[0], b = r[r.length - 1]
    return a[0] === b[0] && a[1] === b[1] ? r : [...r, a]
  }))
}

const out = { type: 'FeatureCollection', features }
writeFileSync(join(OUT, 'countries.geojson'), JSON.stringify(out))
console.log(`countries.geojson: ${features.length} features, ${(JSON.stringify(out).length / 1024).toFixed(0)} KB`)
