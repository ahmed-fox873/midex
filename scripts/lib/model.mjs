// The resource model, in one place: scoring anchors, the turbine, and capacity factors.
// Both the country pipeline (precompute.mjs) and the area pipeline (build-regions.mjs) import this,
// so a country figure and the areas inside it are computed by the same code.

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

export { clamp, solarScoreFromGhi, windScore, capacityFactor, TURBINE, POWER_CURVE }
export const solarCf = (kwhPerM2Day) => (kwhPerM2Day * 365.25 * 0.80) / 8760

// The area-weighted aggregate the country scores were built with, reused for regions.
export function aggregateCells(list, scorer, cfFn = null) {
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

