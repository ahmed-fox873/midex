import { useEffect, useState } from 'react'
import type { CarbonFile, Country, ScoresFile } from './types'

type State<T> = { data: T | null; error: string | null; loading: boolean }

const cache = new Map<string, unknown>()

/** One shared init object: a fresh object each render would re-trigger the loading effect forever. */
// no-store, not no-cache: a stale copy of the map or summary data is how the two languages ended up
// showing different counts of the same countries.
const REVALIDATE: RequestInit = { cache: 'no-store' }

async function loadJson<T>(path: string, init?: RequestInit): Promise<T> {
  if (cache.has(path)) return cache.get(path) as T
  const res = await fetch(path, { ...init, headers: { accept: 'application/json', ...(init?.headers ?? {}) } })
  if (!res.ok) throw new Error(`${path} ${res.status}`)
  const json = (await res.json()) as T
  cache.set(path, json)
  return json
}

function useJson<T>(path: string, init?: RequestInit): State<T> & { retry: () => void } {
  const [state, setState] = useState<State<T>>({ data: (cache.get(path) as T) ?? null, error: null, loading: !cache.has(path) })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let alive = true
    if (cache.has(path) && attempt === 0) return
    setState((s) => ({ ...s, loading: true, error: null }))
    loadJson<T>(path, init)
      .then((d) => { if (alive) setState({ data: d, error: null, loading: false }) })
      .catch((e: Error) => { if (alive) setState({ data: null, error: e.message, loading: false }) })
    return () => { alive = false }
  }, [path, attempt])

  return { ...state, retry: () => setAttempt((n) => n + 1) }
}

export type Summary = {
  meta: { generated_at: string; method_version: string; grid_date: string; carbon_source: string; carbon_fetched_at: string }
  default: {
    iso: string; name_en: string; name_ar: string | null
    solar_insolation: number | null; solar_daily: number | null; wind_50m: number | null; solar_cf?: number | null
    solar_score: number | null; wind_score: number | null
    solar_cells: number; wind_cells: number
    solar_confidence: 'low' | 'medium' | 'high' | null; wind_confidence: 'low' | 'medium' | 'high' | null
    carbon_intensity: number | null; carbon_year: number | null
  }
  top: { solar: { iso: string; name_en: string; name_ar: string | null; score: number | null; insolation: number | null }[]
         wind: { iso: string; name_en: string; name_ar: string | null; score: number | null; insolation: number | null }[] }
}

declare const __BUILD_ID__: string

/** A data URL that cannot be served from an older build's cache. */
export const asset = (path: string) => {
  const url = `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`
  return url.includes('?') ? `${url}&v=${__BUILD_ID__}` : `${url}?v=${__BUILD_ID__}`
}

export const useCountries = () => useJson<Country[]>(asset('data/countries.json'), REVALIDATE)
export const useSummary = () => useJson<Summary>(asset('data/summary.json'), REVALIDATE)
export const useScores = () => useJson<ScoresFile>(asset('data/scores.json'), REVALIDATE)
export const useCarbon = () => useJson<CarbonFile>(asset('data/carbon.json'), REVALIDATE)

/** One row per country from the map file, enough for the landing page to speak for every technology. */
export type WorldShape = {
  iso: string; name_en: string; name_ar: string | null
  best: 'solar' | 'wind' | 'hydro' | null; best_score: number | null
  /** the country-level resource scores, so a count can be stated with its rule beside it */
  solar: number | null; wind: number | null
  carbon_intensity: number | null
  hydro_share: number | null; rankable: boolean
  solar_cells: number; wind_cells: number
}
export const useWorld = () => useJson<{ shapes: WorldShape[] }>(asset('data/world.json'), REVALIDATE)

/** The screening status: what carries parcel data, and what the terrain gate held back and why. */
export const useScreeningStatus = () => useJson<{
  generated_at: string
  published: { iso3: string; physical_share: number | null; share: number | null; blocks: number | null; tiles: number | null; tiles_needed: number | null }[]
  held_back: { iso3: string; reason: string }[]
}>(asset('data/sites/status.json'), REVALIDATE)

/** Which countries already have parcel-level land screening, from the manifest the pipeline writes. */
/** One country's parcel file, so the headline numbers can be read above the fold. */
export const useCountrySite = (iso3: string) => useJson<{
  coverage?: { share?: number | null; physical_share?: number | null; grid_reach_km?: number | null }
  block_total?: number
  meta?: { tiles?: number; tiles_needed?: number; terrain_zoom?: number }
}>(asset(`data/sites/${iso3}.json`), REVALIDATE)

export const useSiteIndex = () => useJson<{ countries: Record<string, { iso3: string; blocks: number; coverage: number | null }> }>(
  asset('data/sites/index.json'),
  REVALIDATE,
)

// Numbers stay in Latin digits in both languages: a scientific figure is read, compared and copied,
// and Arabic-Indic digits break tabular alignment and copy-paste.
export function formatNumber(value: number | null | undefined, digits = 0, _lang: 'ar' | 'en' = 'ar'): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value)
}

export function formatDate(iso: string, lang: 'ar' | 'en'): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { year: 'numeric', month: 'short', day: 'numeric' }).format(d)
}

export type Region = {
  id: string
  name: string
  name_ar?: string | null
  name_local: string | null
  type: string | null
  area_sqkm: number | null
  basis: 'inside' | 'nearest'
  offset_km: number | null
  solar_cells: number
  wind_cells: number
  solar_cf: number | null
  solar_insolation: number | null
  solar_score: number | null
  wind_cf: number | null
  wind_score: number | null
  best: 'solar' | 'wind' | null
}

export type RegionFile = {
  meta: { generated_at: string; method_version: string; boundaries: string; grid: string }
  iso3: string
  country_solar_cf: number | null
  country_wind_cf: number | null
  regions: Region[]
}

/** Areas inside a country. Loaded only when a country page opens, so the home page stays light. */
export function useRegions(iso3: string) {
  return useJson<RegionFile>(asset(`data/regions/${iso3}.json`), REVALIDATE)
}
