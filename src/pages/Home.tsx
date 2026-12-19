import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'
import { useCountries, useSummary, formatDate, formatNumber } from '../lib/data'
import { CountrySearch } from '../components/CountrySearch'
import { Metric, Panel } from '../components/Provenance'
import { ScoreBar } from '../components/ScoreBar'
import { Skeleton } from '../components/Skeleton'
import { HeroScene } from '../components/HeroScene'

type TopRow = { iso: string; name_en: string; name_ar: string | null; score: number | null; insolation: number | null }

function TopCountries() {
  const { t, lang } = useI18n()
  const summary = useSummary()
  const top = summary.data?.top
  if (!top) return null
  const name = (s: TopRow) => (lang === 'ar' && s.name_ar ? s.name_ar : s.name_en)
  return (
    <section className="shell mt-14">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">{lang === 'ar' ? 'أقوى موارد الشمس والرياح' : 'Strongest solar and wind resources'}</h2>
          <p className="muted mt-1 text-xs">
            {lang === 'ar' ? 'مناخ ٢٠٠١–٢٠٢٥ من NASA POWER، وليس قراءة حالية.' : 'NASA POWER climatology 2001–2025, not a live reading.'}
          </p>
        </div>
        <Link to="/map" className="btn-ghost text-xs">{lang === 'ar' ? 'الخريطة الكاملة' : 'Full map'}</Link>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {(['solar', 'wind'] as const).map((tech) => (
          <div key={tech} className="card">
            <div className="text-sm font-semibold">{tech === 'solar' ? t('score_solar') : t('score_wind')}</div>
            <ol className="mt-3 space-y-1.5">
              {(top[tech] as TopRow[]).map((s, i) => (
                <li key={s.iso}>
                  <Link to={`/country/${s.iso}`} className="flex items-center justify-between rounded-lg px-2 py-1.5 text-xs hover:bg-white/6">
                    <span className="flex items-center gap-2">
                      <span className="w-4 text-white/35">{i + 1}</span>
                      <span>{name(s)}</span>
                    </span>
                    <span className="num text-white/60">{formatNumber(s.score, 1, lang)}</span>
                  </Link>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
    </section>
  )
}

export function Home() {
  const { t, lang } = useI18n()
  const countries = useCountries()
  const summary = useSummary()
  const d = summary.data?.default
  const nasaPeriod = 'climatology 2001–2025'

  return (
    <div>
      <section className="shell pt-14 sm:pt-20">
        <div className="grid items-center gap-10 lg:grid-cols-[1fr_340px]">
          <div className="rise">
            <span className="chip">{t('hero_kicker')}</span>
            <h1 className="h-title mt-5">{t('hero_title')}</h1>
            <p className="muted mt-5 max-w-2xl text-base leading-relaxed sm:text-lg">{t('hero_sub')}</p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <a href="#search" className="btn">{t('hero_cta')}</a>
              <Link to="/methodology" className="btn-ghost">{t('hero_cta2')}</Link>
            </div>
            <div id="search" className="mt-8 max-w-xl">
              {countries.data ? <CountrySearch countries={countries.data} /> : <Skeleton className="h-12" />}
            </div>
          </div>
          <div className="order-first flex justify-center lg:order-none lg:justify-end">
            <HeroScene className="max-w-[240px] sm:max-w-[280px] lg:max-w-[360px]" />
          </div>
        </div>
      </section>

      <section className="shell mt-16">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold">{t('proof_title')}</h2>
            <p className="muted mt-1 text-sm">{t('proof_sub')}</p>
          </div>
          {d && (
            <Link to={`/country/${d.iso}`} className="btn-ghost text-xs">
              {lang === 'ar' ? d.name_ar : d.name_en} · {d.iso}
            </Link>
          )}
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {summary.loading || !d ? (
            <>
              <Skeleton /><Skeleton /><Skeleton /><Skeleton />
            </>
          ) : (
            <>
              <Metric label={t('insolation')} value={d.solar_insolation} unit="kWh/m²/yr" source="NASA POWER" period={nasaPeriod} kind="reanalysis" href="https://power.larc.nasa.gov/" />
              <Metric label={t('solar_resource')} value={d.solar_daily} unit="kWh/m²/day" source="NASA POWER" period={nasaPeriod} kind="reanalysis" digits={2} href="https://power.larc.nasa.gov/" />
              <Metric label={t('wind_resource')} value={d.wind_50m} unit="m/s" source="NASA POWER" period={nasaPeriod} kind="reanalysis" digits={2} href="https://power.larc.nasa.gov/" />
              <Metric label={t('carbon_intensity')} value={d.carbon_intensity} unit="gCO₂/kWh" source="Ember" period={d.carbon_year ? String(d.carbon_year) : '—'} kind="reported" href="https://ember-energy.org/data/yearly-electricity-data/" />
            </>
          )}
        </div>
        <p className="muted mt-2 text-xs">{t('resource_basis')}</p>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Panel title={`${t('score_solar')} · ${t('best_quartile')}`}>
            <ScoreBar score={d?.solar_score ?? null} label={`${t('score_solar')} (0–100)`} digits={1} />
            <p className="muted mt-3 text-xs">
              {d ? `${formatNumber(d.solar_cells, 0, lang)} ${t('cells')} · ${t('confidence')}: ${t(`conf_${d.solar_confidence ?? 'low'}`)}` : t('unavailable')}
            </p>
          </Panel>
          <Panel title={`${t('score_wind')} · ${t('best_quartile')}`}>
            <ScoreBar score={d?.wind_score ?? null} label={`${t('score_wind')} (0–100)`} tone="solar" digits={1} />
            <p className="muted mt-3 text-xs">
              {d ? `${formatNumber(d.wind_cells, 0, lang)} ${t('cells')} · ${t('confidence')}: ${t(`conf_${d.wind_confidence ?? 'low'}`)}` : t('unavailable')}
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
              ? 'مؤشر شفاف من ٠ إلى ١٠٠ مبني على الإشعاع الشمسي وسرعة الرياح عند ٥٠ مترًا، بعتبات معلنة في صفحة المنهجية.'
              : 'A transparent 0 to 100 index built on solar irradiance and 50 m wind speed, with its anchors published on the method page.'}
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

      <TopCountries />

      <section className="shell mt-14">
        <div className="glass rounded-2xl p-5">
          <div className="text-xs text-white/50">{t('last_updated')}</div>
          <div className="mt-1 text-sm">
            {summary.data ? formatDate(summary.data.meta.generated_at, lang) : '—'}
            <span className="muted"> · NASA POWER · Ember · IRENA · World Bank · Natural Earth</span>
          </div>
        </div>
      </section>
    </div>
  )
}
