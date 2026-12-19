// One place where a plant's cost, output, displaced fuel and avoided emissions are computed.
// Both the planner and the map call this, so a figure shown in two places cannot disagree.
import { IRENA_2025, OPEX_2023, defaultWacc, lcoe, lifetimeCost, type CostInputs } from './cost'

export type Tech = 'solar' | 'wind' | 'hydro'

/** Lifecycle emissions of the plant itself, IPCC AR5 Annex III medians, gCO2eq/kWh. */
export const LIFECYCLE: Record<Tech, number> = { solar: 48, wind: 11, hydro: 24 }

/** Fossil generation the plant displaces: burned at 40% average efficiency,
 *  one tonne of oil equivalent = 11.63 MWh of heat, one tonne = 7.33 barrels. */
const FOSSIL_EFFICIENCY = 0.4
const TOE_PER_GWH_THERMAL = 86
const BARRELS_PER_TOE = 7.33

export type Outcome = {
  inputs: CostInputs
  capexUsdM: number
  lcoeUsdPerMwh: number
  annualGwh: number
  lifetimeGwh: number
  totalCostUsdM: number
  barrelsYear: number
  toeYear: number
  avoidedTYear: number | null
  avoidedLifetime: number | null
}

export function plantOutcome(args: {
  tech: Tech
  capacityMw: number
  capacityFactor: number | null
  iso3: string
  gridIntensity: number | null
}): Outcome | null {
  const { tech, capacityMw, capacityFactor, iso3, gridIntensity } = args
  if (capacityFactor === null || !(capacityFactor > 0) || !(capacityMw > 0)) return null
  const isOecd = defaultWacc(iso3) === 0.05
  const inputs: CostInputs = {
    capexUsdPerKw: tech === 'solar' ? IRENA_2025.solar_pv.capexUsdPerKw : IRENA_2025.wind_onshore.capexUsdPerKw,
    opexUsdPerKwYear: tech === 'solar'
      ? (isOecd ? OPEX_2023.solar_oecd : OPEX_2023.solar_non_oecd)
      : (isOecd ? OPEX_2023.wind_other_oecd : OPEX_2023.wind_other_non_oecd),
    capacityFactor,
    waccReal: defaultWacc(iso3),
    lifetimeYears: 25,
  }
  const annualGwh = (capacityMw * 1000 * capacityFactor * 8760) / 1_000_000
  const thermalGwh = annualGwh / FOSSIL_EFFICIENCY
  const toeYear = thermalGwh * TOE_PER_GWH_THERMAL
  // GWh * gCO2/kWh = tonnes: 1 GWh = 1e6 kWh, and 1e6 g = 1 tonne, so the factors cancel
  const avoidedTYear = gridIntensity !== null && gridIntensity > LIFECYCLE[tech]
    ? annualGwh * (gridIntensity - LIFECYCLE[tech])
    : null
  return {
    inputs,
    capexUsdM: (capacityMw * 1000 * inputs.capexUsdPerKw) / 1e6,
    lcoeUsdPerMwh: lcoe(inputs) * 1000,
    annualGwh,
    lifetimeGwh: annualGwh * inputs.lifetimeYears,
    totalCostUsdM: lifetimeCost(inputs, capacityMw) / 1e6,
    barrelsYear: toeYear * BARRELS_PER_TOE,
    toeYear,
    avoidedTYear,
    avoidedLifetime: avoidedTYear === null ? null : avoidedTYear * inputs.lifetimeYears,
  }
}

/** Solar capacity factor from daily irradiance: the same 0.80 performance ratio the country
 *  pipeline uses, so a parcel and its country cannot disagree. */
export const solarCf = (kwhPerM2Day: number) => (kwhPerM2Day * 365.25 * 0.8) / 8760

/** Resource score from daily irradiance, 1200 to 2400 kWh/m2/year mapped to 0-100,
 *  identical to scripts/lib/model.mjs solarScoreFromGhi. */
export const solarScoreFromGhi = (kwhPerM2Day: number) => {
  const annual = kwhPerM2Day * 365.25
  return Math.max(0, Math.min(100, ((annual - 1200) / (2400 - 1200)) * 100))
}
