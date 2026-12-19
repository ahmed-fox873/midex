import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useI18n } from '../i18n'
import type { Country } from '../lib/types'

export function CountrySearch({ countries, autoFocus = false }: { countries: Country[]; autoFocus?: boolean }) {
  const { t, lang } = useI18n()
  const [q, setQ] = useState('')
  const nav = useNavigate()

  const results = useMemo(() => {
    const needle = q.trim().toLowerCase()
    if (!needle) return []
    return countries
      .filter((c) => c.name_en.toLowerCase().includes(needle) || (c.name_ar ?? '').includes(needle) || c.iso3.toLowerCase() === needle)
      .slice(0, 8)
  }, [q, countries])

  const name = (c: Country) => (lang === 'ar' && c.name_ar ? c.name_ar : c.name_en)

  return (
    <div className="relative">
      <label className="sr-only" htmlFor="country-search">{t('search_ph')}</label>
      <input
        id="country-search"
        autoFocus={autoFocus}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={t('search_ph')}
        className="w-full rounded-xl border border-white/12 bg-white/6 px-4 py-3.5 text-sm text-paper placeholder:text-white/35 focus:border-leaf-400/60 focus:outline-none"
      />
      {q.trim() && (
        <ul className="absolute z-30 mt-2 w-full overflow-hidden rounded-xl border border-white/10 bg-forest-900/95 shadow-xl backdrop-blur">
          {results.length === 0 && <li className="px-4 py-3 text-sm text-white/50">{t('no_results')}</li>}
          {results.map((c) => (
            <li key={c.iso3}>
              <button
                onClick={() => nav(`/country/${c.iso3}`)}
                className="flex w-full items-center justify-between px-4 py-2.5 text-start text-sm hover:bg-white/6"
              >
                <span>{name(c)}</span>
                <span className="text-xs text-white/40">{c.iso3}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
