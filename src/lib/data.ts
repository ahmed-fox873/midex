import { useEffect, useState } from 'react'
import type { CarbonFile, Country, ScoresFile } from './types'

type State<T> = { data: T | null; error: string | null; loading: boolean }

const cache = new Map<string, unknown>()

async function loadJson<T>(path: string): Promise<T> {
  if (cache.has(path)) return cache.get(path) as T
  const res = await fetch(path, { headers: { accept: 'application/json' } })
  if (!res.ok) throw new Error(`${path} ${res.status}`)
  const json = (await res.json()) as T
  cache.set(path, json)
  return json
}

function useJson<T>(path: string): State<T> & { retry: () => void } {
  const [state, setState] = useState<State<T>>({ data: (cache.get(path) as T) ?? null, error: null, loading: !cache.has(path) })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let alive = true
    if (cache.has(path) && attempt === 0) return
    setState((s) => ({ ...s, loading: true, error: null }))
    loadJson<T>(path)
      .then((d) => { if (alive) setState({ data: d, error: null, loading: false }) })
      .catch((e: Error) => { if (alive) setState({ data: null, error: e.message, loading: false }) })
    return () => { alive = false }
  }, [path, attempt])

  return { ...state, retry: () => setAttempt((n) => n + 1) }
}

export const useCountries = () => useJson<Country[]>('/data/countries.json')
export const useScores = () => useJson<ScoresFile>('/data/scores.json')
export const useCarbon = () => useJson<CarbonFile>('/data/carbon.json')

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
