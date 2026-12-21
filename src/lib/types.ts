export type Country = {
  iso3: string
  iso2: string | null
  name_en: string
  name_ar: string | null
  region: string | null
  income: string | null
  capital: string | null
  /** Arabic capital name from Wikidata, and the QID it came from; null where no Arabic label exists. */
  capital_ar?: string | null
  capital_qid?: string | null
  lat: number | null
  lon: number | null
}

export type Technology = 'solar' | 'wind'

export type CountryScore = {
  best_quartile_score: number | null
  cf_top_quartile?: number | null
  best_insolation_kwh_m2_year?: number | null
  top_quartile_insolation_kwh_m2_year?: number | null
  cf_all_cells?: number | null
  cf_100m_top_quartile?: number | null
  mean_wind_50m?: number | null
  top_quartile_cells?: number
  median_score: number | null
  best_lat: number | null
  best_lon: number | null
  best_raw_value: number | null
  top_quartile_raw_value?: number | null
  cells: number
  coverage: number | null
  confidence: 'low' | 'medium' | 'high' | null
}

export type ScoresFile = {
  meta: {
    method_version: string
    grid_date: string
    generated_at: string
    sources: { key: string; name: string; url: string; period: string; note?: string }[]
  }
  countries: Record<string, { solar?: CountryScore; wind?: CountryScore }>
}

export type CarbonYear = { year: number; intensity: number | null; generation_twh?: number | null; renewables_share?: number | null }

export type CarbonFile = {
  meta: { source: string; url: string; fetched_at: string }
  countries: Record<string, {
    latest_year: number
    intensity: number | null
    renewables_share: number | null
    mix: Record<string, number>
    series: CarbonYear[]
  }>
}
