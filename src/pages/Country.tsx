import { Link, useParams } from 'react-router-dom'
import { useI18n } from '../i18n'
import { formatDate, useCarbon, useCountries, useScores } from '../lib/data'
import { PlantPlanner } from '../components/PlantPlanner'
import { CountrySearch } from '../components/CountrySearch'
import { Skeleton } from '../components/Skeleton'
import { SourceChip } from '../components/Provenance'

export function CountryPage() {
  const { iso3 } = useParams()
  const iso = (iso3 ?? '').toUpperCase()
  const { t, lang } = useI18n()
  const ar = lang === 'ar'
  const countries = useCountries()
  const scores = useScores()
  const carbon = useCarbon()

  const country = countries.data?.find((c) => c.iso3 === iso)
  const score = scores.data?.countries[iso]
  const car = carbon.data?.countries[iso]
  const name = ar ? (country?.name_ar ?? country?.name_en ?? iso) : (country?.name_en ?? iso)

  return (
    <div className="shell py-8">
      <header className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="h-title text-3xl sm:text-4xl">{name}</h1>
          <p className="muted mt-2 text-sm">
            {[country?.region, country?.income, country?.capital].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <SourceChip source="NASA POWER" period="2001–2025" kind="reanalysis" href="https://power.larc.nasa.gov/" />
          {car ? <SourceChip source="Ember" period={String(car.latest_year)} kind="reported" href="https://ember-energy.org/data/yearly-electricity-data/" /> : null}
        </div>
      </header>

      <div className="mt-6">
        {scores.loading ? (
          <Skeleton className="h-72" />
        ) : (
          <PlantPlanner
            place={{
              iso3: iso,
              name,
              solarCf: score?.solar?.cf_top_quartile ?? null,
              insolationKwhM2Year: score?.solar?.top_quartile_insolation_kwh_m2_year ?? null,
              gridIntensity: car?.intensity ?? null,
              carbonYear: car?.latest_year ?? null,
              cells: score?.solar?.cells ?? 0,
            }}
          />
        )}
      </div>

      <section className="mt-8 grid gap-4 md:grid-cols-2">
        <div className="card">
          <h2 className="text-base font-semibold">{ar ? 'مكان آخر' : 'Another place'}</h2>
          <p className="muted mt-1 text-sm">{ar ? 'ابحث عن دولة أخرى، أو اختر نقطة من الخريطة.' : 'Search another country, or pick a point on the map.'}</p>
          <div className="mt-3">
            {countries.data ? <CountrySearch countries={countries.data} /> : <Skeleton className="h-12" />}
          </div>
          <Link to="/map" className="btn-ghost mt-3 text-xs">{ar ? 'الخريطة' : 'Map'}</Link>
        </div>
        <div className="glass rounded-2xl p-5">
          <h2 className="text-base font-semibold">{t('participate')}</h2>
          <p className="muted mt-1 text-sm">{t('participate_body')}</p>
          <Link to="/participate" className="btn mt-3">{t('participate')}</Link>
        </div>
      </section>

      <p className="muted mt-6 text-xs leading-relaxed">
        {ar
          ? 'هذه الأرقام لمكان نموذجي داخل الدولة، محسوبة من شبكة NASA POWER بدرجة واحدة، وليست دراسة جدوى لموقع بعينه. المورد يُقاس على أفضل ٢٥٪ من مساحة الأرض، والتكلفة من مدخلات IRENA المعلنة، والانبعاثات من كثافة كربون شبكة الدولة.'
          : 'These figures describe a representative place in the country, computed from NASA POWER\u2019s one-degree grid, and are not a feasibility study for one exact site. The resource is measured over the best 25% of the land, cost comes from IRENA\u2019s published inputs, and emissions from the country\u2019s grid carbon intensity.'}
      </p>

      {carbon.data && (
        <p className="muted mt-4 text-xs">{t('last_updated')}: {formatDate(carbon.data.meta.fetched_at, lang)}</p>
      )}
    </div>
  )
}
