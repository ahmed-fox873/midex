import { Link, useParams } from 'react-router-dom'
import { useI18n } from '../i18n'
import { formatDate, formatNumber, useCarbon, useCountries, useScores } from '../lib/data'
import { Metric, Panel, SourceChip } from '../components/Provenance'
import { ScoreBar } from '../components/ScoreBar'
import { Sparkline } from '../components/Sparkline'
import { CostPanel } from '../components/CostPanel'
import { ErrorState, Skeleton } from '../components/Skeleton'

const MIX_ORDER = ['Solar', 'Wind', 'Hydro', 'Bioenergy', 'Other renewables', 'Nuclear', 'Gas', 'Coal', 'Other fossil']
const MIX_KEY: Record<string, string> = {
  Solar: 'mix_solar', Wind: 'mix_wind', Hydro: 'mix_hydro', Bioenergy: 'mix_bio',
  'Other renewables': 'mix_other_re', Nuclear: 'mix_nuclear', Gas: 'mix_gas', Coal: 'mix_coal', 'Other fossil': 'mix_other_fossil',
}
const MIX_COLOR: Record<string, string> = {
  Solar: '#fbbf24', Wind: '#2dd4bf', Hydro: '#38bdf8', Bioenergy: '#84cc16',
  'Other renewables': '#a3e635', Nuclear: '#c084fc', Gas: '#f97316', Coal: '#78716c', 'Other fossil': '#57534e',
}

export function CountryPage() {
  const { iso3 = '' } = useParams()
  const iso = iso3.toUpperCase()
  const { t, lang } = useI18n()
  const countries = useCountries()
  const scores = useScores()
  const carbon = useCarbon()

  const country = countries.data?.find((c) => c.iso3 === iso)
  const score = scores.data?.countries?.[iso]
  const car = carbon.data?.countries?.[iso]
  const nasaPeriod = scores.data?.meta.sources?.[0]?.period ?? 'climatology 2001-2025'
  const name = country ? (lang === 'ar' && country.name_ar ? country.name_ar : country.name_en) : iso

  if (countries.error) return <div className="shell py-16"><ErrorState message={t('error')} onRetry={countries.retry} retryLabel={t('retry')} /></div>
  if (countries.loading) return <div className="shell space-y-4 py-16"><Skeleton className="h-24" /><Skeleton className="h-40" /></div>

  return (
    <div className="shell py-10">
      <Link to="/" className="text-xs text-white/45 hover:text-white/70">← {t('nav_home')}</Link>

      <header className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="h-title text-3xl sm:text-4xl">{name}</h1>
          <p className="muted mt-2 text-sm">
            {[country?.region, country?.income, country?.capital].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <SourceChip source="NASA POWER" period={nasaPeriod} kind="reanalysis" href="https://power.larc.nasa.gov/" />
          {car ? <SourceChip source="Ember" period={String(car.latest_year)} kind="reported" href="https://ember-energy.org/data/yearly-electricity-data/" /> : null}
        </div>
      </header>

      <section className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Metric label={t('insolation')} value={score?.solar?.top_quartile_insolation_kwh_m2_year ?? null} unit="kWh/m²/yr" source="NASA POWER" period={nasaPeriod} kind="reanalysis" href="https://power.larc.nasa.gov/" />
        <Metric label={t('solar_resource')} value={score?.solar?.top_quartile_raw_value ?? null} unit="kWh/m²/day" source="NASA POWER" period={nasaPeriod} kind="reanalysis" digits={2} href="https://power.larc.nasa.gov/" />
        <Metric label={t('wind_resource')} value={score?.wind?.top_quartile_raw_value ?? null} unit="m/s" source="NASA POWER" period={nasaPeriod} kind="reanalysis" digits={2} href="https://power.larc.nasa.gov/" />
        <Metric label={t('carbon_intensity')} value={car?.intensity ?? null} unit="gCO₂/kWh" source="Ember" period={car ? String(car.latest_year) : '—'} kind="reported" href="https://ember-energy.org/data/yearly-electricity-data/" />
      </section>
      <p className="muted mt-2 text-xs">{t('resource_basis')}</p>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title={t('score_solar')} aside={<SourceChip source="NASA POWER" period={nasaPeriod} kind="computed" />}>
          <div className="space-y-4">
            <ScoreBar score={score?.solar?.best_quartile_score ?? null} label={t('best_quartile')} digits={1} />
            <ScoreBar score={score?.solar?.median_score ?? null} label={t('median')} digits={1} />
          </div>
          {score?.solar && (score.solar.best_quartile_score ?? 0) >= 99.95 && score.solar.top_quartile_insolation_kwh_m2_year ? (
            <p className="muted mt-3 text-xs">
              {lang === 'ar' ? 'الإشعاع السنوي لأفضل ٢٥٪ من المساحة' : 'Annual insolation over the best 25% of the land'}: <span className="num">{formatNumber(score.solar.top_quartile_insolation_kwh_m2_year, 0, lang)}</span> kWh/m²/yr
            </p>
          ) : null}
          <p className="muted mt-4 text-xs">
            {score?.solar
              ? `${formatNumber(score.solar.cells, 0, lang)} ${t('cells')} · ${t('confidence')}: ${t(`conf_${score.solar.confidence ?? 'low'}`)}${score.solar.best_lat !== null ? ` · ${formatNumber(score.solar.best_lat, 1, lang)}, ${formatNumber(score.solar.best_lon, 1, lang)}` : ''}`
              : t('unavailable')}
          </p>
        </Panel>

        <Panel title={t('score_wind')} aside={<SourceChip source="NASA POWER" period={nasaPeriod} kind="computed" />}>
          <div className="space-y-4">
            <ScoreBar score={score?.wind?.best_quartile_score ?? null} label={t('best_quartile')} tone="solar" digits={1} />
            <ScoreBar score={score?.wind?.median_score ?? null} label={t('median')} tone="solar" digits={1} />
          </div>
          <p className="muted mt-4 text-xs">
            {score?.wind
              ? `${formatNumber(score.wind.cells, 0, lang)} ${t('cells')} · ${t('confidence')}: ${t(`conf_${score.wind.confidence ?? 'low'}`)}`
              : t('unavailable')}
          </p>
        </Panel>
      </div>

      <p className="muted mt-3 text-xs">{t('disclaimer')}</p>

      <div className="glass mt-4 rounded-2xl p-5">
        <h3 className="text-sm font-semibold">{t('screening_title')}</h3>
        <p className="muted mt-2 text-xs leading-relaxed">{t('screening_body')}</p>
        <a href="https://www.nrel.gov/gis/renewable-energy-potential" target="_blank" rel="noreferrer noopener" className="mt-2 inline-block text-xs text-leaf-300 hover:underline">
          NREL · renewable energy potential
        </a>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Panel title={t('carbon_intensity')} aside={car ? <SourceChip source="Ember" period={String(car.latest_year)} kind="reported" /> : undefined}>
          {car ? (
            <>
              <div className="num text-3xl font-bold">{car.intensity === null ? t('unavailable') : formatNumber(car.intensity, 0, lang)} <span className="text-sm font-medium text-white/55">gCO₂/kWh</span></div>
              <div className="mt-3"><Sparkline points={car.series.map((s) => ({ year: s.year, value: s.intensity }))} /></div>
              <div className="muted mt-2 text-xs" dir="ltr">{car.series[0]?.year}–{car.latest_year}</div>
            </>
          ) : <p className="muted text-sm">{t('unavailable')}</p>}
        </Panel>

        <Panel title={t('mix_title')} aside={car ? <SourceChip source="Ember" period={String(car.latest_year)} kind="reported" /> : undefined}>
          {car ? (
            <>
              <div className="num text-3xl font-bold">
                {car.renewables_share === null ? t('unavailable') : `${formatNumber(car.renewables_share, 1, lang)}%`}
                <span className="ms-2 text-xs font-medium text-white/50">{t('renewables_share')}</span>
              </div>
              <div className="mt-4 flex h-3 w-full overflow-hidden rounded-full bg-white/8" role="img" aria-label={t('mix_title')}>
                {MIX_ORDER.filter((k) => (car.mix[k] ?? 0) > 0.05).map((k) => (
                  <span key={k} style={{ width: `${car.mix[k]}%`, background: MIX_COLOR[k] ?? '#64748b' }} title={`${t(MIX_KEY[k] as keyof typeof t)} ${car.mix[k]}%`} />
                ))}
              </div>
              <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                {MIX_ORDER.filter((k) => (car.mix[k] ?? 0) > 0.05).map((k) => (
                  <li key={k} className="flex items-center gap-2">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: MIX_COLOR[k] ?? '#64748b' }} />
                    <span className="text-white/65">{t(MIX_KEY[k] as keyof typeof t)}</span>
                    <span className="num ms-auto text-white/45">{formatNumber(car.mix[k], 1, lang)}%</span>
                  </li>
                ))}
              </ul>
            </>
          ) : <p className="muted text-sm">{t('unavailable')}</p>}
        </Panel>

        <CostPanel
          iso3={iso}
          gridIntensity={car?.intensity ?? null}
          solarCf={score?.solar?.cf_top_quartile ?? null}
          windCf={score?.wind?.cf_top_quartile ?? null}
          solarCells={score?.solar?.cells ?? 0}
          windCells={score?.wind?.cells ?? 0}
        />
      </div>

      <section className="mt-8">
        <div className="glass flex flex-wrap items-center justify-between gap-4 rounded-2xl p-6">
          <div>
            <h2 className="text-xl font-semibold">{t('participate')}</h2>
            <p className="muted mt-1 max-w-xl text-sm">{t('participate_body')}</p>
          </div>
          <Link to="/participate" className="btn">{t('participate')}</Link>
        </div>
      </section>

      {carbon.data && (
        <p className="muted mt-6 text-xs">{t('last_updated')}: {formatDate(carbon.data.meta.fetched_at, lang)}</p>
      )}
    </div>
  )
}
