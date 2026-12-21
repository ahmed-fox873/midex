// The value of the electricity a plant displaces. This is the site's answer to "how much money does
// it save", and it is deliberately not called a saving or a revenue: the plant does not sell power
// here, it displaces generation the country already pays for. Every input is named, and the
// benchmark is the midpoint of a published range, not a number of ours.
//
// Benchmark source: IRENA (2026), Renewable power generation costs in 2025, executive summary:
// the LCOE of new gas-fired generation reached about USD 100/MWh in high gas cost markets
// (Italy, Germany, Japan) and stayed in the USD 50-60/MWh range where gas is cheap.
// 75 is the midpoint of that published range. The visitor can change it, and the page says so.

export const FOSSIL_BENCHMARK = {
  usdPerMwh: 75,
  lowUsdPerMwh: 53,
  highUsdPerMwh: 100,
  source: 'IRENA (2026), Renewable power generation costs in 2025',
  basis: 'new gas-fired generation: about USD 100/MWh in high gas cost markets, USD 53/MWh where gas is cheap',
  retrieved: '2026-12-21',
} as const

/** Share of a country's electricity generated from fossil fuels, in percent, from Ember's mix. */
export function fossilSharePct(mix: Record<string, number> | null | undefined): number | null {
  if (!mix) return null
  const parts = ['Coal', 'Gas', 'Other fossil']
    .map((k) => mix[k])
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
  if (!parts.length) return null
  return parts.reduce((a, b) => a + b, 0)
}

export type Displaced = {
  fossilSharePct: number
  benchmarkUsdPerMwh: number
  annualMwh: number
  grossAnnualUsd: number
  opexAnnualUsd: number
  netAnnualUsd: number
  /** Years of net value to repay the build cost, or null when it never does at this benchmark. */
  paybackYears: number | null
  lifetimeGrossUsd: number
  lifetimeNetUsd: number
}

/**
 * Value of the fossil generation a plant displaces in a year, and what that means for the build
 * cost. Assumes the plant's output displaces the country's fossil generation in proportion to its
 * share of the grid, and that the benchmark price is what that generation costs.
 */
export function displacedValue(args: {
  annualGwh: number
  capexUsdM: number
  capacityMw: number
  opexUsdPerKwYear: number
  fossilSharePct: number | null
  benchmarkUsdPerMwh: number
  lifetimeYears: number
}): Displaced | null {
  const { annualGwh, capexUsdM, capacityMw, opexUsdPerKwYear, fossilSharePct: share, benchmarkUsdPerMwh, lifetimeYears } = args
  if (!(annualGwh > 0) || !(benchmarkUsdPerMwh > 0) || !(capacityMw > 0)) return null
  if (share === null || !Number.isFinite(share)) return null
  const annualMwh = annualGwh * 1000
  const grossAnnualUsd = annualMwh * (share / 100) * benchmarkUsdPerMwh
  const opexAnnualUsd = capacityMw * 1000 * opexUsdPerKwYear
  const netAnnualUsd = grossAnnualUsd - opexAnnualUsd
  const capexUsd = capexUsdM * 1e6
  return {
    fossilSharePct: share,
    benchmarkUsdPerMwh,
    annualMwh,
    grossAnnualUsd,
    opexAnnualUsd,
    netAnnualUsd,
    paybackYears: netAnnualUsd > 0 ? capexUsd / netAnnualUsd : null,
    lifetimeGrossUsd: grossAnnualUsd * lifetimeYears,
    lifetimeNetUsd: netAnnualUsd * lifetimeYears - capexUsd,
  }
}
