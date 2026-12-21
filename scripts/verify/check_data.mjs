// Data checks that need no browser: they re-derive what the site publishes from the files it ships,
// with code written separately from the pipeline, and they fail loudly instead of skipping.
// Run: node scripts/verify/check_data.mjs [--quiet]
import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..')
const DATA = path.join(ROOT, 'public', 'data')
const read = (p) => JSON.parse(fs.readFileSync(path.join(DATA, p), 'utf8'))

const results = []
const notes = []
// A gap is allowed only when it is written down with its reason AND the site says it in those words:
// the `stated` string is looked for in the app source, so a gap cannot be excused silently.
const GAPS = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'verify', 'stated_gaps.json'), 'utf8'))
const SRC = []
for (const dir of ['src']) {
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name)
      if (e.isDirectory()) walk(f)
      else if (/\.(ts|tsx)$/.test(e.name)) SRC.push(fs.readFileSync(f, 'utf8'))
    }
  }
  walk(path.join(ROOT, dir))
}
const srcText = SRC.join('\n')
const excuse = (iso, what) => {
  const g = GAPS.find((x) => x.iso === iso && x.what === what)
  if (!g) return null
  if (!srcText.includes(g.stated)) return `gap for ${iso}/${what} is excused but the site never says: "${g.stated}"`
  return null
}
const gapOrProblem = (iso, what, problem) => {
  const missingStatement = excuse(iso, what)
  if (missingStatement) return [missingStatement]
  if (GAPS.some((x) => x.iso === iso && x.what === what)) { notes.push(`${iso}: ${what} unavailable, stated on the page - ${GAPS.find((x) => x.iso === iso && x.what === what).reason}`); return [] }
  return [problem]
}
const check = (name, fn) => {
  try {
    const problems = fn() ?? []
    results.push({ name, ok: problems.length === 0, problems: problems.slice(0, 8), count: problems.length })
  } catch (e) {
    results.push({ name, ok: false, problems: [`threw: ${String(e).slice(0, 200)}`], count: 1 })
  }
}

// ---------------------------------------------------------------- geometry
const inRing = (x, y, ring) => {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1]
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}
const inPolygon = (pt, rings) => inRing(pt[0], pt[1], rings[0]) && !rings.slice(1).some((r) => inRing(pt[0], pt[1], r))
const inGeometry = (pt, g) =>
  g.type === 'Polygon' ? inPolygon(pt, g.coordinates) : g.coordinates.some((p) => inPolygon(pt, p))

/** Distance in km from a point to the nearest edge of a polygon: how far outside the boundary a
 *  parcel actually is, rather than whether a 1:110m ring happens to contain its centre. */
const kmToEdge = (pt, g) => {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates
  let best = Infinity
  const kx = 111.32 * Math.cos((pt[1] * Math.PI) / 180), ky = 110.57
  for (const rings of polys) for (const ring of rings) {
    for (let i = 1; i < ring.length; i++) {
      const [x1, y1] = ring[i - 1], [x2, y2] = ring[i]
      const ax = (pt[0] - x1) * kx, ay = (pt[1] - y1) * ky
      const bx = (x2 - x1) * kx, by = (y2 - y1) * ky
      const len2 = bx * bx + by * by
      const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, (ax * bx + ay * by) / len2))
      const dx = ax - t * bx, dy = ay - t * by
      best = Math.min(best, Math.hypot(dx, dy))
    }
  }
  return best
}

// The territory a country's own numbers are defined over. Natural Earth's Morocco ring covers
// Western Sahara; the score, the parcels and the regions all cut at the same latitude.
const TERRITORY_CUT = { MAR: 27.67 }

// The screening model, restated here from the published rule so a change in the pipeline cannot
// quietly pass: score = 100 * (0.6 * resource + 0.4 * access), resource from daily irradiance
// 4.5-7.5 kWh/m2/day, access = exp(-penalty/30) * voltage factor.
const VOLTAGE_FACTOR = { hv: 0.95, mv: 0.6, lv: 0.35, unknown: 0.75 }
const solarScore = (ghi) => Math.round(100 * (0.6 * Math.max(0, Math.min(1, (ghi - 4.5) / 3.0)) + 0) * 10) / 10
const blockScore = (b) =>
  Math.round(100 * (0.6 * Math.max(0, Math.min(1, (b.ghi_daily - 4.5) / 3.0)) + 0.4 * Math.exp(-b.penalty / 30) * (VOLTAGE_FACTOR[b.grid_class] ?? 0.75)) * 10) / 10

// The boundary a country's parcels are screened against is the 1:110m ring the mask is drawn from,
// not the simplified path the world map draws: testing against the drawn path reported border
// parcels as outside their country when they were inside it.
const shapeByIso = new Map()
const NE_FILE = path.join(ROOT, '.cache', 'naturalearth-110m.json')
if (fs.existsSync(NE_FILE)) {
  const ne = JSON.parse(fs.readFileSync(NE_FILE, 'utf8'))
  for (const f of ne.features) {
    const iso = String([f.properties.ISO_A3, f.properties.ISO_A3_EH, f.properties.ADM0_A3].find((v) => v && v !== '-99') ?? '').toUpperCase()
    if (iso && !shapeByIso.has(iso)) shapeByIso.set(iso, f.geometry)
  }
}
const drawn = read('countries.geojson')
const drawnByIso = new Map()
for (const f of drawn.features) if (f.properties.iso) drawnByIso.set(f.properties.iso, f.geometry)

// The drawn map is a 1000x500 world: a country under about two pixels cannot be drawn on it, so it
// is reachable by search and by its own page but has no shape to test. For those, the boundary comes
// from the 1:10m admin-1 file, which is the same outline the score is computed against.
const ADMIN1 = path.join(ROOT, '.cache', 'admin1.geojson')
const admin1Shape = (iso) => {
  // the 1:10m file is 40 MB; the two countries that need it are cached as outlines so a repeated
  // run of the suite costs milliseconds instead of seconds
  const cached = path.join(ROOT, '.cache', `verify-outline-${iso}.json`)
  if (fs.existsSync(cached)) return JSON.parse(fs.readFileSync(cached, 'utf8'))
  if (!fs.existsSync(ADMIN1)) return null
  const a = JSON.parse(fs.readFileSync(ADMIN1, 'utf8'))
  const polys = []
  for (const f of a.features) {
    if (String(f.properties.adm0_a3 ?? '').toUpperCase() !== iso) continue
    if (f.geometry.type === 'Polygon') polys.push(f.geometry.coordinates)
    else polys.push(...f.geometry.coordinates)
  }
  const shape = polys.length ? { type: 'MultiPolygon', coordinates: polys } : null
  if (shape) fs.writeFileSync(cached, JSON.stringify(shape))
  return shape
}

const index = read('sites/index.json')
const status = read('sites/status.json')
const countries = read('countries.json')
const scores = read('scores.json')
const carbon = read('carbon.json')
const published = Object.keys(index.countries).sort()
const siteFiles = fs.readdirSync(path.join(DATA, 'sites')).filter((f) => f.endsWith('.json') && !['index.json', 'status.json'].includes(f)).map((f) => f.replace('.json', ''))
const site = (iso) => read(`sites/${iso}.json`)

// 1. every published parcel inside the territory the country is defined by
check('parcels inside their own territory', () => {
  const bad = []
  for (const iso of published) {
    const d = site(iso)
    const cut = TERRITORY_CUT[iso]
    const shape = shapeByIso.get(iso) ?? admin1Shape(iso)
    if (!shape) { bad.push(`${iso}: no boundary to test against, in either boundary file`); continue }
    let cutOff = 0, far = 0, near = 0, first = null, farFirst = null
    for (const b of d.blocks) {
      if (cut !== undefined && b.lat < cut) { cutOff++; first = first ?? `${b.lat},${b.lon}`; continue }
      if (!inGeometry([b.lon, b.lat], shape)) {
        // a block centre can sit a little outside a 1:110m ring because the ring is coarse and the
        // mask is rasterised: that is a boundary sliver. More than 3 km outside is a real error.
        const km = kmToEdge([b.lon, b.lat], shape)
        if (km > 3) { far++; farFirst = farFirst ?? `${b.lat},${b.lon} (${km.toFixed(1)} km out)` }
        else near++
      }
    }
    if (cutOff) bad.push(`${iso}: ${cutOff} blocks outside the territory cut${first ? ` (first ${first})` : ''}`)
    if (far) bad.push(`${iso}: ${far}/${d.blocks.length} blocks more than 3 km outside its boundary (first ${farFirst})`)
    if (near) notes.push(`${iso}: ${near} blocks within 3 km of the boundary (coarse 1:110m ring)`)
  }
  return bad
})

// 2. the file set agrees with itself about which countries are published
check('published set is the same in every file', () => {
  const bad = []
  const inStatus = new Set(status.published.map((p) => p.iso3))
  for (const iso of published) if (!inStatus.has(iso)) bad.push(`${iso}: in index.json, not in status.json`)
  for (const iso of inStatus) if (!published.includes(iso)) bad.push(`${iso}: in status.json, not in index.json`)
  for (const iso of siteFiles) if (!published.includes(iso)) bad.push(`${iso}: has a parcel file, is not published`)
  for (const iso of published) if (!siteFiles.includes(iso)) bad.push(`${iso}: published, has no parcel file`)
  for (const iso of published) if (!countries.some((c) => c.iso3 === iso)) bad.push(`${iso}: not in countries.json`)
  for (const iso of status.held_back.map((h) => h.iso3)) if (published.includes(iso)) bad.push(`${iso}: held back and published`)
  return bad
})

// 3. every published country has the resource, carbon and map entry its page reads
check('published countries have scores, carbon and a map shape', () => {
  const bad = []
  for (const iso of published) {
    if (!scores.countries[iso]) bad.push(...gapOrProblem(iso, 'scores', `${iso}: no entry in scores.json`))
    if (!carbon.countries[iso]) bad.push(`${iso}: no entry in carbon.json`)
    if (!shapeByIso.has(iso) && !drawnByIso.has(iso)) {
      const g = admin1Shape(iso)
      const span = g ? Math.max(...g.coordinates.map((p) => Math.max(...p[0].map((c) => c[0])))) - Math.min(...g.coordinates.map((p) => Math.min(...p[0].map((c) => c[0])))) : null
      notes.push(`${iso}: too small to draw on the 1000x500 world map${span !== null ? ` (${(span / 360 * 1000).toFixed(1)} px wide)` : ''}; reachable by search and by its own page`)
    }
  }
  return bad
})

// 4. the headline percentages are the arithmetic of the cells they claim
check('coverage percentages equal their own cells', () => {
  const bad = []
  for (const iso of published) {
    const c = site(iso).coverage
    if (!c || !c.land_cells) { bad.push(`${iso}: no land cells`); continue }
    if (c.physical_share !== null) {
      const want = Math.round(((c.physical_cells ?? 0) / c.land_cells) * 1000) / 10
      if (Math.abs(want - c.physical_share) > 0.11) bad.push(`${iso}: physical_share ${c.physical_share} but cells give ${want}`)
    }
    if (c.share !== null) {
      const want = Math.round(((c.suitable_cells ?? 0) / c.land_cells) * 1000) / 10
      if (Math.abs(want - c.share) > 0.11) bad.push(`${iso}: share ${c.share} but cells give ${want}`)
      if (c.physical_share !== null && c.share > c.physical_share + 0.11) bad.push(`${iso}: grid-reachable ${c.share} exceeds physical ${c.physical_share}`)
    }
  }
  return bad
})

// 5. every stored parcel score is the score the stated rule produces from that parcel's own numbers
check('parcel scores follow the published rule', () => {
  const bad = []
  for (const iso of published) {
    const d = site(iso)
    let worst = 0, at = null
    for (const b of d.blocks) {
      if (typeof b.ghi_daily !== 'number' || typeof b.penalty !== 'number' || typeof b.score !== 'number') { bad.push(`${iso}: parcel missing ghi/penalty/score`); break }
      const diff = Math.abs(blockScore(b) - b.score)
      if (diff > worst) { worst = diff; at = `${b.lat},${b.lon}` }
    }
    if (worst > 0.15) bad.push(`${iso}: worst parcel score off by ${worst.toFixed(2)} at ${at}`)
  }
  return bad
})

// 6. the index and status copies of a country's numbers match its own file
check('index and status repeat the parcel file', () => {
  const bad = []
  for (const iso of published) {
    const d = site(iso)
    const i = index.countries[iso]
    if (i.blocks !== d.block_total) bad.push(`${iso}: index blocks ${i.blocks} vs file ${d.block_total}`)
    if (Math.abs((i.coverage ?? -1) - (d.coverage.share ?? -2)) > 0.11) bad.push(`${iso}: index coverage ${i.coverage} vs file ${d.coverage.share}`)
    const s = status.published.find((p) => p.iso3 === iso)
    if (s && Math.abs((s.share ?? -1) - (d.coverage.share ?? -2)) > 0.11) bad.push(`${iso}: status share ${s.share} vs file ${d.coverage.share}`)
    if (s && Math.abs((s.physical_share ?? -1) - (d.coverage.physical_share ?? -2)) > 0.11) bad.push(`${iso}: status physical ${s.physical_share} vs file ${d.coverage.physical_share}`)
  }
  return bad
})

// 7. nothing on the site is an empty, zero or impossible value where a number is required
check('no empty or impossible numbers in the published data', () => {
  const bad = []
  const range = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi
  for (const iso of published) {
    const d = site(iso)
    if (!range(d.coverage.land_cells, 1, 1e9)) bad.push(`${iso}: land_cells ${d.coverage.land_cells}`)
    if (!(d.block_total >= d.blocks.length)) bad.push(`${iso}: block_total ${d.block_total} < listed ${d.blocks.length}`)
    if (!range(d.meta.grid_km, 0.1, 50)) bad.push(`${iso}: grid ${d.meta.grid_km} km`)
    if (d.meta.tiles !== d.meta.tiles_needed) bad.push(`${iso}: terrain ${d.meta.tiles}/${d.meta.tiles_needed} tiles`)
    for (const b of d.blocks) {
      if (!range(b.area_km2, 0.1, 5000)) bad.push(`${iso}: parcel area ${b.area_km2}`)
      if (!range(b.score, 0, 100)) bad.push(`${iso}: parcel score ${b.score}`)
      if (!range(b.grid_km, 0, 200)) bad.push(`${iso}: grid_km ${b.grid_km}`)
      if (b.ghi_daily !== null && !range(b.ghi_daily, 2, 9)) bad.push(`${iso}: ghi ${b.ghi_daily}`)
    }
  }
  for (const iso of published) {
    const c = carbon.countries[iso]
    if (c && c.intensity !== null && !range(c.intensity, 0, 1500)) bad.push(`${iso}: grid intensity ${c.intensity}`)
    const s = scores.countries[iso]
    if (s?.solar && !range(s.solar.best_quartile_score, 0, 100)) bad.push(`${iso}: solar score ${s.solar.best_quartile_score}`)
    if (s?.wind && !range(s.wind.best_quartile_score, 0, 100)) bad.push(`${iso}: wind score ${s.wind.best_quartile_score}`)
  }
  return bad
})

// 8. a score is never published on a handful of cells without the count travelling with it
check('a score on fewer than 16 cells carries its cell count', () => {
  const bad = []
  let low = 0
  for (const iso of published) {
    const s = scores.countries[iso]
    if (!s) continue
    for (const tech of ['solar', 'wind']) {
      const t = s[tech]
      if (!t || t.best_quartile_score === null) continue
      if (typeof t.cells !== 'number' || !(t.cells > 0)) { bad.push(`${iso}: ${tech} score with no cell count`); continue }
      if (t.cells < 16) low++
    }
  }
  if (low) notes.push(`${low} scores rest on fewer than 16 cells; each prints its cell count beside the number`)
  return bad
})

// 9. the regions of a country are inside it too
check('regions inside their own territory', () => {
  const bad = []
  for (const iso of published) {
    const p = path.join(DATA, 'regions', `${iso}.json`)
    if (!fs.existsSync(p)) { bad.push(...gapOrProblem(iso, 'regions', `${iso}: no regions file`)); continue }
    const r = JSON.parse(fs.readFileSync(p, 'utf8'))
    const cut = TERRITORY_CUT[iso]
    for (const reg of r.regions ?? []) {
      if (typeof reg.lat === 'number' && cut !== undefined && reg.lat < cut) bad.push(`${iso}: region ${reg.name} at ${reg.lat} is outside the territory cut`)
    }
  }
  return bad
})

// 10. the hydro layer, where it exists: every reach has flow, a fall and a power that follows from
// them, and a country never looks drier than it is because a terrain tile was missing
check('hydro reaches are complete and their power follows from their own numbers', () => {
  const bad = []
  const dir = path.join(DATA, 'hydro')
  if (!fs.existsSync(dir)) return bad
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json') && !x.includes('-structures'))) {
    const iso = f.replace('.json', '')
    const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))
    if (!Array.isArray(d.reaches) || !d.reaches.length) bad.push(`${iso}: hydro file with no reaches`)
    if (!d.meta?.licence) bad.push(`${iso}: hydro file without a licence line`)
    for (const r of d.reaches) {
      if (!(r.cms > 0)) bad.push(`${iso}: reach ${r.id} flow ${r.cms}`)
      if (!(r.head_m >= 0)) bad.push(`${iso}: reach ${r.id} head ${r.head_m}`)
      const want = (9.81 * 1000 * r.cms * r.head_m * (d.meta?.efficiency ?? 0.85)) / 1e6
      if (Math.abs(want - r.mw) > Math.max(0.05, want * 0.02)) bad.push(`${iso}: reach ${r.id} power ${r.mw} but its own numbers give ${want.toFixed(2)}`)
      if (!Array.isArray(r.p) || r.p.length < 2) bad.push(`${iso}: reach ${r.id} without geometry`)
    }
  }
  return bad
})

const failed = results.filter((r) => !r.ok)
for (const r of results) {
  console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.ok ? '' : `  (${r.count})`}`)
  if (!r.ok) for (const p of r.problems) console.log(`        ${p}`)
}
if (notes.length) {
  console.log(`\nnotes (not failures):`)
  for (const n of notes) console.log(`        ${n}`)
}
console.log(`\n${results.length - failed.length}/${results.length} checks passed`)
process.exit(failed.length ? 1 : 0)
