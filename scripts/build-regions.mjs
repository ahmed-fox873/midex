// Builds the area level: every first-level administrative region (governorate, province, state)
// with the solar and wind resource computed from the NASA POWER cells that fall inside it.
//
// Resolution, stated plainly: NASA POWER's solar grid is 1 degree, about 111 km on a side, and the
// wind grid is finer (0.5 x 0.625 degrees). A region's number is the area-weighted aggregate of the
// cells whose centres fall inside its boundary, so it is a regional average, not a plot-level answer.
//
// Boundaries: Natural Earth 1:10m admin-1, public domain.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { solarScoreFromGhi, windScore, capacityFactor, solarCf, aggregateCells } from './lib/model.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'public', 'data')
const CACHE = join(ROOT, '.cache')

const admin = JSON.parse(readFileSync(join(CACHE, 'admin1.geojson'), 'utf8'))
const scores = JSON.parse(readFileSync(join(OUT, 'scores.json'), 'utf8'))
// the country scores exclude glaciated cells; the area layer must too, or Greenland disagrees with itself
const glacierGeoms = JSON.parse(readFileSync(join(CACHE, 'naturalearth-glaciers.json'), 'utf8')).features.map((f) => f.geometry)
const onGlacier = (lon, lat) => glacierGeoms.some((g) => inGeometry(lon, lat, g))

const rings = (geometry) => {
  if (geometry.type === 'Polygon') return [geometry.coordinates]
  if (geometry.type === 'MultiPolygon') return geometry.coordinates
  return []
}

const bboxOf = (geometry) => {
  let minLon = 180, maxLon = -180, minLat = 90, maxLat = -90
  for (const poly of rings(geometry)) for (const ring of poly) for (const [lon, lat] of ring) {
    if (lon < minLon) minLon = lon
    if (lon > maxLon) maxLon = lon
    if (lat < minLat) minLat = lat
    if (lat > maxLat) maxLat = lat
  }
  return { minLon, maxLon, minLat, maxLat }
}

const inRing = (lon, lat, ring) => {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

const inGeometry = (lon, lat, geometry) => {
  for (const poly of rings(geometry)) {
    if (!poly.length) continue
    if (!inRing(lon, lat, poly[0])) continue
    let inHole = false
    for (let k = 1; k < poly.length; k++) if (inRing(lon, lat, poly[k])) { inHole = true; break }
    if (!inHole) return true
  }
  return false
}

// every cached NASA tile, so the cells are the same ones the country figures were built from
// cells are bucketed by whole degree so a region only looks at the cells inside its own box
const loadCells = (prefix, param) => {
  const buckets = new Map()
  let total = 0
  for (const name of readdirSync(CACHE)) {
    if (!name.startsWith(prefix) || !name.endsWith('.json')) continue
    const tile = JSON.parse(readFileSync(join(CACHE, name), 'utf8'))
    for (const f of tile.features ?? []) {
      const [lon, lat] = f.geometry.coordinates
      const v = f.properties.parameter[param]?.ANN
      if (typeof v !== 'number' || v <= -900) continue
      const key = `${Math.floor(lon)},${Math.floor(lat)}`
      const list = buckets.get(key) ?? []
      list.push({ lon, lat, value: v })
      buckets.set(key, list)
      total++
    }
  }
  return { buckets, total }
}

const cellsIn = (index, geometry, bbox) => {
  const out = []
  for (let x = Math.floor(bbox.minLon); x <= Math.floor(bbox.maxLon); x++) {
    for (let y = Math.floor(bbox.minLat); y <= Math.floor(bbox.maxLat); y++) {
      const list = index.buckets.get(`${x},${y}`)
      if (!list) continue
      for (const c of list) {
        if (c.lon < bbox.minLon || c.lon > bbox.maxLon || c.lat < bbox.minLat || c.lat > bbox.maxLat) continue
        if (inGeometry(c.lon, c.lat, geometry) && !onGlacier(c.lon, c.lat)) out.push(c)
      }
    }
  }
  return out
}

const solarIndex = loadCells('nasa-sw-', 'ALLSKY_SFC_SW_DWN')
const windIndex = loadCells('nasa-ws50-', 'WS50M')
console.log(`cells: ${solarIndex.total} solar, ${windIndex.total} wind`)

// a region smaller than one cell can have no cell centre inside it; rather than borrow a neighbour
// silently, take the nearest cell and label the number as coming from outside the boundary
const nearestCells = (index, lon, lat, maxDeg = 2.5) => {
  let best = null, bestD = Infinity
  for (let x = Math.floor(lon - maxDeg); x <= Math.floor(lon + maxDeg); x++) {
    for (let y = Math.floor(lat - maxDeg); y <= Math.floor(lat + maxDeg); y++) {
      for (const c of index.buckets.get(`${x},${y}`) ?? []) {
        const d = Math.hypot(c.lon - lon, c.lat - lat)
        if (d < bestD) { bestD = d; best = c }
      }
    }
  }
  return best && bestD <= maxDeg ? { cell: best, distance: Math.round(bestD * 111) } : null
}

const centroidOf = (geometry) => {
  let lon = 0, lat = 0, n = 0
  for (const poly of rings(geometry)) for (const [x, y] of poly[0]) { lon += x; lat += y; n++ }
  return n ? { lon: lon / n, lat: lat / n } : null
}

// Territory rules, the same ones the country score and the parcel screen use: Natural Earth's
// Morocco ring covers Western Sahara, so its admin-1 units are not Moroccan regions here.
const TERRITORY_CUT = { MAR: 27.67 }
const ONLY = process.env.ONLY ? process.env.ONLY.split(',').map((s) => s.trim().toUpperCase()) : null

const byCountry = new Map()
for (const f of admin.features) {
  const iso = f.properties.adm0_a3
  if (!scores.countries[iso]) continue
  if (ONLY && !ONLY.includes(iso)) continue
  const cut = TERRITORY_CUT[iso]
  if (cut !== undefined) {
    const c = centroidOf(f.geometry)
    if (c && c.lat < cut) continue
  }
  const list = byCountry.get(iso) ?? []
  list.push(f)
  byCountry.set(iso, list)
}

mkdirSync(join(OUT, 'regions'), { recursive: true })
// every write carries the time it was made, so a file can be dated without guessing
const STAMP = new Date().toISOString()

const INDEX_FILE = join(OUT, 'regions', 'index.json')
const previousIndex = ONLY && existsSync(INDEX_FILE) ? JSON.parse(readFileSync(INDEX_FILE, 'utf8')) : null
const index = { meta: { generated_at: STAMP, method_version: scores.meta.method_version, boundaries: 'Natural Earth 1:10m admin-1, public domain', grid: 'NASA POWER 1 degree solar, 0.5x0.625 degree wind, climatology 2001-2025' }, countries: previousIndex?.countries ?? {} }

let written = 0
for (const [iso, features] of byCountry) {
  const regions = []
  const countrySolar = []
  const countryWind = []
  for (const f of features) {
    const bbox = bboxOf(f.geometry)
    let s = cellsIn(solarIndex, f.geometry, bbox)
    let w = cellsIn(windIndex, f.geometry, bbox)
    let basis = 'inside'
    let offsetKm = 0
    if (!s.length) {
      const centre = centroidOf(f.geometry)
      const near = centre ? nearestCells(solarIndex, centre.lon, centre.lat) : null
      if (near) { s = [near.cell]; basis = 'nearest'; offsetKm = near.distance }
    }
    if (!w.length) {
      const centre = centroidOf(f.geometry)
      const near = centre ? nearestCells(windIndex, centre.lon, centre.lat) : null
      if (near) w = [near.cell]
    }
    countrySolar.push(...s)
    countryWind.push(...w)
    const solar = s.length ? aggregateCells(s, solarScoreFromGhi, solarCf) : null
    const wind = w.length ? aggregateCells(w, windScore, capacityFactor) : null
    regions.push({
      id: f.properties.adm1_code ?? f.properties.name,
      name: f.properties.name,
      // the admin-1 source carries an Arabic name for most divisions; the Arabic page uses it, and
      // falls back to the published name rather than to an invented transliteration
      name_ar: f.properties.name_ar ?? null,
      name_local: f.properties.name_local ?? null,
      type: f.properties.type_en ?? null,
      area_sqkm: f.properties.area_sqkm ? Math.round(f.properties.area_sqkm) : null,
      basis,
      offset_km: basis === 'nearest' ? offsetKm : null,
      solar_cells: s.length,
      wind_cells: w.length,
      solar_cf: solar?.cf_top_quartile ?? null,
      solar_insolation: solar?.top_quartile_insolation_kwh_m2_year ?? null,
      // the score is the stated anchor applied to the value shown beside it, as at country level
      solar_score: solar?.top_quartile_insolation_kwh_m2_year == null
        ? null
        : Math.round(solarScoreFromGhi(solar.top_quartile_insolation_kwh_m2_year / 365.25) * 10) / 10,
      wind_cf: wind?.cf_top_quartile ?? null,
      wind_50m: wind?.top_quartile_raw_value ?? null,
      wind_score: wind?.top_quartile_raw_value == null ? null : Math.round(windScore(wind.top_quartile_raw_value) * 10) / 10,
      best: solar === null && wind === null
        ? null
        : (solar?.top_quartile_insolation_kwh_m2_year == null ? -1 : solarScoreFromGhi(solar.top_quartile_insolation_kwh_m2_year / 365.25))
          >= (wind?.top_quartile_raw_value == null ? -1 : windScore(wind.top_quartile_raw_value)) ? 'solar' : 'wind',
    })
  }
  if (!regions.length) continue
  // the country figure recomputed from exactly these cells: if it disagrees with scores.json, the two
  // pipelines are not measuring the same thing and the build should say so
  const checkSolar = countrySolar.length ? aggregateCells(countrySolar, solarScoreFromGhi, solarCf) : null
  const checkWind = countryWind.length ? aggregateCells(countryWind, windScore, capacityFactor) : null
  // equal scores are ordered by the resource behind them, so a tie is still a ranking
  regions.sort((a, b) =>
    (b.solar_score ?? -1) - (a.solar_score ?? -1) ||
    (b.solar_insolation ?? -1) - (a.solar_insolation ?? -1) ||
    (b.wind_50m ?? -1) - (a.wind_50m ?? -1))
  writeFileSync(join(OUT, 'regions', `${iso}.json`), JSON.stringify({
    meta: { ...index.meta, generated_at: STAMP },
    iso3: iso,
    country_solar_cf: checkSolar?.cf_top_quartile ?? null,
    country_wind_cf: checkWind?.cf_top_quartile ?? null,
    regions,
  }))
  index.countries[iso] = {
    n: regions.length,
    solar_cf: checkSolar?.cf_top_quartile ?? null,
    wind_cf: checkWind?.cf_top_quartile ?? null,
    published_solar_cf: scores.countries[iso]?.solar?.cf_top_quartile ?? null,
    published_wind_cf: scores.countries[iso]?.wind?.cf_top_quartile ?? null,
  }
  written++
}

index.meta.generated_at = STAMP
writeFileSync(join(OUT, 'regions', 'index.json'), JSON.stringify(index))
console.log(`regions: ${written} countries written`)

const mismatches = Object.entries(index.countries).filter(([, v]) => v.solar_cf !== null && v.published_solar_cf !== null && Math.abs(v.solar_cf - v.published_solar_cf) > 0.02)
console.log(`country-level check: ${mismatches.length} of ${written} countries disagree with scores.json by more than 0.02 in solar capacity factor`)
if (mismatches.length) console.log(mismatches.slice(0, 5).map(([iso, v]) => `${iso}: regions ${v.solar_cf} vs country ${v.published_solar_cf}`).join('\n'))
