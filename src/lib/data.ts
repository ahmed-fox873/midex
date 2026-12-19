import { useEffect, useState } from 'react'
import type { CarbonFile, Country, ScoresFile } from './types'

type State<T> = { data: T | null; error: string | null; loading: boolean }

const cache = new Map<string, unknown>()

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
  }, [path, attempt, init])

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

export const asset = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`

export const useCountries = () => useJson<Country[]>(asset('data/countries.json'), { cache: 'no-cache' })
export const useSummary = () => useJson<Summary>(asset('data/summary.json'), { cache: 'no-cache' })
export const useScores = () => useJson<ScoresFile>(asset('data/scores.json'), { cache: 'no-cache' })
export const useCarbon = () => useJson<CarbonFile>(asset('data/carbon.json'), { cache: 'no-cache' })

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
