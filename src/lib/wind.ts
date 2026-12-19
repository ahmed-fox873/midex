// The wind machine the model uses. Kept in one place so the site, the precompute job and the
// scientific report can never drift apart.
//
// Power curve: published Vestas V112-3.0 MW curve, tabulated values from the Open Energy Platform
// turbine library (ODbL 1.0) as republished at windfarmdata.co.uk, retrieved 19 December 2026.
// Linear interpolation between the published points. Below cut-in and above cut-out the output is zero.
// This is a real machine curve, not a cubic approximation: at 6 m/s the published curve gives 557 kW
// where a cubic ramp from 3 to 11 m/s would give roughly 114 kW.
export const TURBINE = {
  model: 'Vestas V112-3.0 MW',
  ratedMW: 3.0,
  rotorM: 112,
  hubM: 94,
  cutInMs: 3.0,
  ratedMs: 11.0,
  cutOutMs: 25.0,
  shearExponent: 0.143, // one-seventh power law from 50 m to hub height, stated as an assumption
  curveSource: 'Open Energy Platform turbine library (ODbL 1.0), retrieved 2026-12-19',
} as const

/** Published curve, kW by hub height wind speed in m/s. */
export const POWER_CURVE: ReadonlyArray<readonly [number, number]> = [
  [3.0, 23], [3.5, 68], [4.0, 130], [4.5, 206], [5.0, 301], [5.5, 418],
  [6.0, 557], [6.5, 720], [7.0, 912], [7.5, 1130], [8.0, 1377], [8.5, 1654],
  [9.0, 1954], [9.5, 2272], [10.0, 2572], [10.5, 2808], [11.0, 3000],
]

/** Instantaneous electrical output in kW for a given hub-height wind speed. */
export function powerKW(v: number): number {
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

/** Rayleigh probability density for a mean wind speed. */
function rayleigh(v: number, mean: number): number {
  if (mean <= 0) return 0
  return (Math.PI / 2) * (v / (mean * mean)) * Math.exp((-Math.PI / 4) * (v / mean) ** 2)
}

/** Capacity factor from the 50 m mean wind, sheared to hub height, integrated over a Rayleigh distribution. */
export function capacityFactor(meanWind50: number, shear = TURBINE.shearExponent): number {
  const hub = meanWind50 * (TURBINE.hubM / 50) ** shear
  let num = 0
  let den = 0
  for (let v = 0; v <= 40; v += 0.05) {
    const f = rayleigh(v, hub)
    num += powerKW(v) * f
    den += TURBINE.ratedMW * 1000 * f
  }
  return den === 0 ? 0 : num / den
}
