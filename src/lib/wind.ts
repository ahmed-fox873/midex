// The wind machine the model uses. Kept in one place so the site, the precompute job and the
// scientific report can never drift apart.
export const TURBINE = {
  model: 'Vestas V112-3.0 MW',
  ratedMW: 3.0,
  rotorM: 112,
  hubM: 84,
  cutInMs: 3.0,
  ratedMs: 12.0,
  cutOutMs: 25.0,
  shearExponent: 0.143, // one-seventh power law, stated as an assumption
} as const

/** Instantaneous electrical output in kW for a given hub-height wind speed. */
export function powerKW(v: number): number {
  const { ratedMW, cutInMs, ratedMs, cutOutMs } = TURBINE
  if (v < cutInMs || v >= cutOutMs) return 0
  const ratedKW = ratedMW * 1000
  if (v >= ratedMs) return ratedKW
  const x = (v - cutInMs) / (ratedMs - cutInMs)
  return ratedKW * x * x * x // cubic ramp between cut-in and rated
}

/** Rayleigh probability density for a mean wind speed. */
function rayleigh(v: number, mean: number): number {
  if (mean <= 0) return 0
  return (Math.PI / 2) * (v / (mean * mean)) * Math.exp((-Math.PI / 4) * (v / mean) ** 2)
}

/** Capacity factor from the 50 m mean wind, sheared to hub height, integrated over Rayleigh. */
export function capacityFactor(meanWind50: number, shear = TURBINE.shearExponent): number {
  const hub = meanWind50 * (TURBINE.hubM / 50) ** shear
  let num = 0
  let den = 0
  for (let v = 0; v <= 40; v += 0.1) {
    const f = rayleigh(v, hub)
    num += powerKW(v) * f
    den += TURBINE.ratedMW * 1000 * f
  }
  return den === 0 ? 0 : num / den
}
