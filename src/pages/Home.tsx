import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'
import { formatDate, formatNumber, useCountries, useSummary } from '../lib/data'
import { CountrySearch } from '../components/CountrySearch'
import { HeroScene } from '../components/HeroScene'
import { PlantPlanner } from '../components/PlantPlanner'
import { Skeleton } from '../components/Skeleton'
import { useReveal } from '../components/Reveal'

export function Home() {
  const { t, lang } = useI18n()
  const ar = lang === 'ar'
  const countries = useCountries()
  const summary = useSummary()
  const d = summary.data?.default
  const topRef = useReveal<HTMLDivElement>()

  return (
    <div>
      <section className="shell pt-10 sm:pt-16">
        <div className="grid items-center gap-8 lg:grid-cols-[1fr_320px]">
          <div className="rise">
            <span className="chip">{ar ? 'موقع لمحطة شمسية، بأرقام محسوبة' : 'A site for a solar plant, with computed numbers'}</span>
            <h1 className="h-title mt-5">
              {ar ? 'أين تبني محطة شمسية، وكم تنتج، وكم توفّر؟' : 'Where to build a solar plant, what it produces, what it saves'}
            </h1>
            <p className="muted mt-4 max-w-2xl text-base leading-relaxed sm:text-lg">
              {ar
                ? 'اختر مكانًا، وحدّد سعة المحطة، وسترى تكلفتها، والطاقة التي ستنتجها، والوقود الأحفوري الذي تستبدله، والانبعاثات التي تتجنّبها. كل رقم محسوب من مصدر مفتوح ومكتوب بجانبه من أين جاء.'
                : 'Pick a place, set the plant size, and see what it costs, how much electricity it produces, how much fossil fuel it displaces, and how much CO2 it avoids. Every figure is computed from an open source, and the source is printed beside it.'}
            </p>
            <div id="search" className="mt-6 max-w-xl">
              {countries.data ? <CountrySearch countries={countries.data} /> : <Skeleton className="h-12" />}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Link to="/map" className="btn-ghost text-sm">
                {ar ? 'اختر مكانًا من الخريطة' : 'Pick a place on the map'}
              </Link>
              <Link to="/participate" className="btn-ghost text-sm">
                {t('participate')}
              </Link>
            </div>
          </div>
          <div className="order-first flex justify-center lg:order-none lg:justify-end">
            <HeroScene className="max-w-[240px] sm:max-w-[280px] lg:max-w-[340px]" />
          </div>
        </div>
      </section>

      <section className="shell mt-10">
        {d ? (
          <PlantPlanner
            place={{
              iso3: d.iso,
              name: ar ? (d.name_ar ?? d.name_en) : d.name_en,
              solarCf: d.solar_cf ?? null,
              insolationKwhM2Year: d.solar_insolation,
              gridIntensity: d.carbon_intensity,
              carbonYear: d.carbon_year,
              cells: d.solar_cells,
            }}
          />
        ) : (
          <Skeleton className="h-72" />
        )}
      </section>

      <section className="shell mt-14">
        <div ref={topRef} className="reveal">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl font-bold">{ar ? 'أقوى أماكن الشمس' : 'Strongest solar places'}</h2>
              <p className="muted mt-1 text-sm">
                {ar ? 'مرتّبة بأفضل ٢٥٪ من مساحة كل دولة، لا بأفضل نقطة فيها.' : 'Ranked by the best 25% of each country\u2019s land, not its single best point.'}
              </p>
            </div>
            <Link to="/map" className="btn-ghost text-xs">{ar ? 'الخريطة' : 'Map'}</Link>
          </div>

          <ol className="mt-4 grid gap-2 sm:grid-cols-2">
            {(summary.data?.top.solar ?? []).map((c, i) => (
              <li key={c.iso}>
                <Link to={`/country/${c.iso}`} className="card flex items-center justify-between gap-3 py-3 hover:border-white/15">
                  <span className="flex items-center gap-3">
                    <span className="num w-6 text-xs text-white/35">{i + 1}</span>
                    <span className="text-sm font-medium">{ar ? (c.name_ar ?? c.name_en) : c.name_en}</span>
                  </span>
                  <span className="num text-sm text-leaf-300">
                    {c.insolation === null ? t('unavailable') : `${formatNumber(c.insolation, 0, lang)} kWh/m²/yr`}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="shell mt-12">
        <div className="glass flex flex-wrap items-center justify-between gap-4 rounded-2xl p-6">
          <div>
            <h2 className="text-xl font-semibold">{t('participate')}</h2>
            <p className="muted mt-1 max-w-xl text-sm">{t('participate_body')}</p>
          </div>
          <Link to="/participate" className="btn">{t('participate')}</Link>
        </div>
        <div className="mt-4 text-xs text-white/40">
          {summary.data ? formatDate(summary.data.meta.generated_at, lang) : '—'}
          <span> · NASA POWER · Ember · IRENA · World Bank · Natural Earth</span>
        </div>
      </section>
    </div>
  )
}
