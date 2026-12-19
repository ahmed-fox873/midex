import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'
import { useCarbon, useCountries, useScores, formatDate, formatNumber } from '../lib/data'
import { CountrySearch } from '../components/CountrySearch'
import { Metric, Panel } from '../components/Provenance'
import { ScoreBar } from '../components/ScoreBar'
import { Skeleton } from '../components/Skeleton'

const DEFAULT_ISO = 'EGY'

export function Home() {
  const { t, lang } = useI18n()
  const countries = useCountries()
  const scores = useScores()
  const carbon = useCarbon()

  const c = countries.data?.find((x) => x.iso3 === DEFAULT_ISO)
  const score = scores.data?.countries?.[DEFAULT_ISO]
  const car = carbon.data?.countries?.[DEFAULT_ISO]

  const nasaPeriod = scores.data?.meta.sources?.[0]?.period ?? 'climatology 2001-2025'

  return (
    <div>
      <section className="shell pt-14 sm:pt-20">
        <div className="rise max-w-3xl">
          <span className="chip">{t('hero_kicker')}</span>
          <h1 className="h-title mt-5">
            {t('hero_title')}
          </h1>
          <p className="muted mt-5 text-base leading-relaxed sm:text-lg">{t('hero_sub')}</p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <a href="#search" className="btn">{t('hero_cta')}</a>
            <Link to="/methodology" className="btn-ghost">{t('hero_cta2')}</Link>
          </div>
        </div>

        <div id="search" className="mt-10 max-w-xl">
          {countries.data ? <CountrySearch countries={countries.data} /> : <Skeleton className="h-12" />}
        </div>
      </section>

      <section className="shell mt-16">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold">{t('proof_title')}</h2>
            <p className="muted mt-1 text-sm">{t('proof_sub')}</p>
          </div>
          {c && (
            <Link to={`/country/${c.iso3}`} className="btn-ghost text-xs">
              {lang === 'ar' ? c.name_ar ?? c.name_en : c.name_en} · {c.iso3}
            </Link>
          )}
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {scores.loading || carbon.loading ? (
            <>
              <Skeleton /><Skeleton /><Skeleton /><Skeleton />
            </>
          ) : (
            <>
              <Metric
                label={t('insolation')}
                value={score?.solar?.best_raw_value ? Math.round(score.solar.best_raw_value * 365.25) : null}
                unit="kWh/m²/yr"
                source="NASA POWER"
                period={nasaPeriod}
                kind="reanalysis"
                href="https://power.larc.nasa.gov/"
              />
              <Metric
                label={t('solar_resource')}
                value={score?.solar?.best_raw_value ?? null}
                unit="kWh/m²/day"
                source="NASA POWER"
                period={nasaPeriod}
                kind="reanalysis"
                digits={2}
                href="https://power.larc.nasa.gov/"
              />
              <Metric
                label={t('wind_resource')}
                value={score?.wind?.best_raw_value ?? null}
                unit="m/s"
                source="NASA POWER"
                period={nasaPeriod}
                kind="reanalysis"
                digits={2}
                href="https://power.larc.nasa.gov/"
              />
              <Metric
                label={t('carbon_intensity')}
                value={car?.intensity ?? null}
                unit="gCO₂/kWh"
                source="Ember"
                period={car ? String(car.latest_year) : '—'}
                kind="reported"
                href="https://ember-energy.org/data/yearly-electricity-data/"
              />
            </>
          )}
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Panel title={`${t('score_solar')} · ${t('best_quartile')}`}>
            <ScoreBar score={score?.solar?.best_quartile_score ?? null} label={`${t('score_solar')} (0–100)`} />
            <p className="muted mt-3 text-xs">
              {score?.solar ? `${formatNumber(score.solar.cells, 0, lang)} ${t('cells')} · ${t('confidence')}: ${t(`conf_${score.solar.confidence ?? 'low'}`)}` : t('unavailable')}
            </p>
          </Panel>
          <Panel title={`${t('score_wind')} · ${t('best_quartile')}`}>
            <ScoreBar score={score?.wind?.best_quartile_score ?? null} label={`${t('score_wind')} (0–100)`} tone="solar" />
            <p className="muted mt-3 text-xs">
              {score?.wind ? `${formatNumber(score.wind.cells, 0, lang)} ${t('cells')} · ${t('confidence')}: ${t(`conf_${score.wind.confidence ?? 'low'}`)}` : t('unavailable')}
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
      </section>

      <section className="shell mt-16 grid gap-4 md:grid-cols-3">
        <div className="card rise">
          <h3 className="text-lg font-semibold">{t('score_solar')} / {t('score_wind')}</h3>
          <p className="muted mt-2 text-sm">
            {lang === 'ar'
              ? 'مؤشر شفاف من ٠ إلى ١٠٠ مبني على الإشعاع الشمسي وسرعة الرياح عند ٥٠ مترًا، بأوزان معلنة في صفحة المنهجية.'
              : 'A transparent 0 to 100 index built on solar irradiance and 50 m wind speed, with anchors published on the method page.'}
          </p>
        </div>
        <div className="card rise">
          <h3 className="text-lg font-semibold">{t('cost_next')}</h3>
          <p className="muted mt-2 text-sm">
            {lang === 'ar'
              ? 'تكلفة الكهرباء تُحسب من تكلفة إنشاء IRENA وتشغيلها وسعر خصم معلن وسعة فعلية من المورد الحقيقي.'
              : 'Electricity cost is computed from IRENA installed cost and O&M, a stated discount rate, and a capacity factor from the real resource.'}
          </p>
        </div>
        <div className="card rise">
          <h3 className="text-lg font-semibold">{t('participate')}</h3>
          <p className="muted mt-2 text-sm">{t('participate_body')}</p>
        </div>
      </section>

      <section className="shell mt-14">
        <div className="glass rounded-2xl p-5">
          <div className="text-xs text-white/50">{t('last_updated')}</div>
          <div className="mt-1 text-sm">
            {carbon.data ? formatDate(carbon.data.meta.fetched_at, lang) : '—'}
            <span className="muted"> · NASA POWER · Global Solar Atlas · Ember · IRENA · World Bank</span>
          </div>
        </div>
      </section>
    </div>
  )
}
