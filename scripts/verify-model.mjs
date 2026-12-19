// Checks that the country join and the wind model are not silently wrong.
//   1. implied land area per country vs World Bank surface area
//   2. antimeridian handling in the point in polygon test
//   3. land-average wind capacity factor with the V112-3.0 MW, for comparison with the report
// Run: node scripts/verify-model.mjs
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'

const ROOT = join(dirname(new URL(import.meta.url).pathname), '..')
const CACHE = join(ROOT, '.cache')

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
function capacityFactor(mean50, shear = TURBINE.shear) {
  const hub = mean50 * (TURBINE.hubM / 50) ** shear
  let n = 0, d = 0
  for (let v = 0; v <= 40; v += 0.1) { const f = rayleigh(v, hub); n += powerKW(v) * f; d += TURBINE.ratedMW * 1000 * f }
  return d === 0 ? 0 : n / d
}

function inRing([x, y], ring) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j]
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}
function ringSpan(ring) {
  let min = 180, max = -180
  for (const [lon] of ring) { min = Math.min(min, lon); max = Math.max(max, lon) }
  return { min, max, width: max - min }
}
// A polygon that crosses the antimeridian is tested at lon, lon+360 and lon-360.
function inPolygon(pt, geom) {
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates
  for (const poly of polys) {
    const outer = poly[0]
    const span = ringSpan(outer)
    const candidates = span.width > 180 ? [pt[0], pt[0] + 360, pt[0] - 360] : [pt[0]]
    for (const x of candidates) {
      const p = [x, pt[1]]
      if (inRing(p, outer) && !poly.slice(1).some((h) => inRing(p, h))) return true
    }
  }
  return false
}

const geo = JSON.parse(readFileSync(join(CACHE, 'naturalearth-110m.json'), 'utf8'))
const byIso = new Map()
let crossing = []
for (const f of geo.features) {
  const p = f.properties
  const iso = [p.ISO_A3, p.ISO_A3_EH, p.ADM0_A3].find((v) => v && v !== '-99')
  if (!iso) continue
  byIso.set(String(iso).toUpperCase(), f.geometry)
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
  for (const poly of polys) if (ringSpan(poly[0]).width > 180) { crossing.push(`${iso} (${p.ADMIN})`); break }
}
console.log('polygons crossing the antimeridian:', crossing.length ? crossing.join(', ') : 'none')

// same territory decisions as the pipeline: Morocco excludes Western Sahara, France keeps only metropolitan parts
const bboxOfGeom = (geom) => {
  let minLon = 180, maxLon = -180, minLat = 90, maxLat = -90
  const walk = (c) => { if (typeof c[0] === 'number') { minLon = Math.min(minLon, c[0]); maxLon = Math.max(maxLon, c[0]); minLat = Math.min(minLat, c[1]); maxLat = Math.max(maxLat, c[1]) } else c.forEach(walk) }
  walk(geom.coordinates)
  return { minLon, maxLon, minLat, maxLat }
}
const inCountry = (lon, lat, iso) => {
  const geom = byIso.get(iso)
  if (!geom) return false
  if (!inPolygon([lon, lat], geom)) return false
  if (iso === 'MAR') { if (lat < 27.67) return false; if (byIso.get('ESH') && inPolygon([lon, lat], byIso.get('ESH'))) return false }
  return true
}
// France: keep metropolitan parts only
{
  const fra = byIso.get('FRA')
  if (fra && fra.type === 'MultiPolygon') {
    const parts = fra.coordinates.filter((poly) => {
      const b = bboxOfGeom({ type: 'Polygon', coordinates: poly })
      return b.minLon > -10 && b.minLat > 40
    })
    if (parts.length) byIso.set('FRA', { type: 'MultiPolygon', coordinates: parts })
  }
}

// all cached solar tiles
const solarTiles = readdirSync(CACHE).filter((f) => f.startsWith('nasa-sw-'))
const cells = []
for (const f of solarTiles) {
  const j = JSON.parse(readFileSync(join(CACHE, f), 'utf8'))
  for (const feat of j.features ?? []) {
    const [lon, lat] = feat.geometry.coordinates
    const v = feat.properties.parameter.ALLSKY_SFC_SW_DWN?.ANN
    if (typeof v === 'number' && v > -900) cells.push({ lon, lat })
  }
}
const windCells = []
for (const f of readdirSync(CACHE).filter((x) => x.startsWith('nasa-ws50-'))) {
  const j = JSON.parse(readFileSync(join(CACHE, f), 'utf8'))
  for (const feat of j.features ?? []) {
    const [lon, lat] = feat.geometry.coordinates
    const v = feat.properties.parameter.WS50M?.ANN
    if (typeof v === 'number' && v > -900) windCells.push({ lon, lat, v })
  }
}
console.log(`cached cells: solar ${cells.length}, wind ${windCells.length}`)

const CHECK = ['EGY', 'DEU', 'FRA', 'SAU', 'IND', 'DZA', 'LBY', 'ESP', 'TUR', 'PAK', 'KEN', 'MAR', 'POL', 'ITA']
// one request per country: the multi-country form of this endpoint answers with an HTML error page
const published = new Map()
for (const iso of CHECK) {
  try {
    const r = await fetch(`https://api.worldbank.org/v2/country/${iso}/indicator/AG.SRF.TOTL.K2?format=json&mrnev=1`)
    const j = await r.json()
    const row = j?.[1]?.[0]
    if (row?.value) published.set(iso, row.value)
  } catch { /* leave it unknown rather than guessing */ }
}

console.log('\nimplied land area vs World Bank surface area')
console.log('iso  cells   implied km2   published km2   ratio')
for (const iso of CHECK) {
  const geom = byIso.get(iso)
  if (!geom) { console.log(iso, 'no polygon'); continue }
  let area = 0, n = 0
  for (const c of cells) {
    if (!inCountry(c.lon, c.lat, iso)) continue
    area += 111.32 ** 2 * Math.cos((c.lat * Math.PI) / 180); n++
  }
  const pub = published.get(iso)
  console.log(`${iso} ${String(n).padStart(5)} ${String(Math.round(area)).padStart(12)} ${String(pub ? Math.round(pub) : '?').padStart(15)} ${pub ? (area / pub).toFixed(2) : '-'}`)
}

// land-average wind capacity factor over the covered cells.
// Cells are filtered to land with the same point in polygon join and weighted by cell area, because a plain
// mean over the raw grid silently includes ocean cells, and ocean wind is stronger than land wind.
const isLand = (lon, lat) => {
  for (const [iso, geom] of byIso) {
    if (iso === 'ATA') continue
    if (inCountry(lon, lat, iso)) return true
  }
  return false
}
const landCells = windCells.filter((c) => isLand(c.lon, c.lat))
console.log(`\nwind cells: ${windCells.length} cached, ${landCells.length} on land`)
for (const hub of [84, 100]) {
  let num = 0, den = 0
  for (const c of landCells) {
    const h = c.v * (hub / 50) ** TURBINE.shear
    let n2 = 0, d2 = 0
    for (let v = 0; v <= 40; v += 0.05) { const f = rayleigh(v, h); n2 += powerKW(v) * f; d2 += TURBINE.ratedMW * 1000 * f }
    const cf = d2 === 0 ? 0 : n2 / d2
    const area = 111.32 ** 2 * Math.cos((c.lat * Math.PI) / 180)
    num += cf * area
    den += area
  }
  console.log(`  area-weighted land mean CF at ${hub} m hub: ${(num / den).toFixed(3)}`)
}
const meanWind = landCells.reduce((s2, c) => s2 + c.v, 0) / landCells.length
console.log(`  mean 50 m wind over land cells: ${meanWind.toFixed(2)} m/s`)
