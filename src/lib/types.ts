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
