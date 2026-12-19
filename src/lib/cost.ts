// Levelised cost of electricity, computed from published inputs. Nothing here is a scraped LCOE:
// the number the site shows is this formula's output, with every input named.
//
// Inputs (IRENA, Renewable power generation costs in 2025, published July 2026, 2025 USD):
//   total installed cost: solar PV 667 USD/kW, onshore wind 976 USD/kW  (Figure S1, read from the rendered page)
//   capacity factor: 16% solar PV, 36% onshore wind, global weighted average (Figure S1)
// O&M (IRENA, Renewable Power Generation Costs in 2023, Annex I Table A3 for wind, Table A4 for solar):
//   solar PV 18.2 USD/kW/yr in OECD and 9.6 elsewhere; onshore wind per country 20 to 88 USD/kW/yr
// WACC: IRENA Annex I Table A1 regional default, 5% real for OECD and China, 7.5% real elsewhere,
//   with the visitor able to change it, because IRENA's country-specific WACC tool is not open data.
// Economic life: 25 years for solar PV and wind (IRENA Table A1).

export type CostInputs = {
  capexUsdPerKw: number
  opexUsdPerKwYear: number
  capacityFactor: number
  waccReal: number
  lifetimeYears: number
}

export const IRENA_2025 = {
  solar_pv: { capexUsdPerKw: 667, globalCf: 0.16, lcoeUsdPerMwh: 44 },
  wind_onshore: { capexUsdPerKw: 976, globalCf: 0.36, lcoeUsdPerMwh: 33 },
} as const

export const OPEX_2023 = {
  solar_oecd: 18.2,
  solar_non_oecd: 9.6,
  wind_other_oecd: 40,
  wind_other_non_oecd: 33,
} as const

/** Real WACC default from IRENA Table A1 (2020 values): 5% OECD and China, 7.5% elsewhere. */
export function defaultWacc(iso3: string): number {
  const OECD = new Set(['AUS','AUT','BEL','CAN','CHL','COL','CRI','CZE','DNK','EST','FIN','FRA','DEU','GRC','HUN','ISL','IRL','ISR','ITA','JPN','KOR','LVA','LTU','LUX','MEX','NLD','NZL','NOR','POL','PRT','SVK','SVN','ESP','SWE','CHE','TUR','GBR','USA'])
  return OECD.has(iso3) || iso3 === 'CHN' ? 0.05 : 0.075
}

/** LCOE in USD/kWh, real terms, no subsidies, no fuel cost. */
export function lcoe(inputs: CostInputs): number {
  const { capexUsdPerKw, opexUsdPerKwYear, capacityFactor, waccReal, lifetimeYears } = inputs
  if (!(capacityFactor > 0) || !(lifetimeYears > 0)) return Number.NaN
  const annuity = (1 - Math.pow(1 + waccReal, -lifetimeYears)) / waccReal
  const annualKwhPerKw = capacityFactor * 8760
  const discountedCapex = capexUsdPerKw
  const discountedOpex = opexUsdPerKwYear * annuity
  const discountedEnergy = annualKwhPerKw * annuity
  return (discountedCapex + discountedOpex) / discountedEnergy
}

/** Lifetime cost of a plant of a given size, in USD. */
export function lifetimeCost(inputs: CostInputs, capacityMw: number): number {
  const kw = capacityMw * 1000
  const annuity = (1 - Math.pow(1 + inputs.waccReal, -inputs.lifetimeYears)) / inputs.waccReal
  return kw * (inputs.capexUsdPerKw + inputs.opexUsdPerKwYear * annuity)
}
