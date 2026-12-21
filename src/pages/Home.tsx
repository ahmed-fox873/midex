import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'
import { formatDate, formatNumber, useCarbon, useCountries, useScreeningStatus, useSummary, useWorld } from '../lib/data'
import { fossilSharePct } from '../lib/value'
import { CountrySearch } from '../components/CountrySearch'
import { HeroScene } from '../components/HeroScene'
import { PlantPlanner } from '../components/PlantPlanner'
import { Skeleton } from '../components/Skeleton'
import { useReveal } from '../components/Reveal'

export function Home() {
  const { t, lang } = useI18n()
  const ar = lang === 'ar'
  const status = useScreeningStatus()
  const countries = useCountries()
  const summary = useSummary()
  const world = useWorld()
  const carbon = useCarbon()
  const d = summary.data?.default
  const fossil = fossilSharePct(d ? carbon.data?.countries[d.iso]?.mix : null)
  const topRef = useReveal<HTMLDivElement>()

  const shapes = world.data?.shapes ?? []
  const techCount = { solar: 0, wind: 0, hydro: 0 }
  let hydroCount = 0
  let hydroLeader: { name: string; share: number } | null = null
  // the same 16-cell rule the map uses: a country counted here is one the map actually colours
  for (const sh of shapes) {
    const cells = sh.best === 'solar' ? sh.solar_cells : sh.best === 'wind' ? sh.wind_cells : 0
    if (sh.rankable && sh.best && (cells ?? 0) >= 16) techCount[sh.best] += 1
    if (sh.rankable && sh.hydro_share !== null && sh.hydro_share >= 20) hydroCount += 1
    if (sh.hydro_share !== null && sh.hydro_share > 0 && (!hydroLeader || sh.hydro_share > hydroLeader.share)) {
      hydroLeader = { name: ar ? (sh.name_ar ?? sh.name_en) : sh.name_en, share: sh.hydro_share }
    }
  }
  const solarLead = summary.data?.top.solar?.[0] ?? null
  const windLead = summary.data?.top.wind?.[0] ?? null

  // The headline count: sovereign states ranked on ONE grid, so the solar and wind totals describe
  // the same countries and can be compared. The wind grid is about three times finer than the solar
  // grid, so counting each technology on its own grid flatters wind; that count is kept, labelled,
  // as a secondary figure.
  const carbonByIso = carbon.data?.countries ?? {}
  const onCommonGrid = shapes.filter((sh) => {
    if (!sh.rankable) return false
    if (!(sh.solar_cells >= 16)) return false
    const ci = carbonByIso[sh.iso]
    return ci ? ci.intensity !== null : false
  })
  const solarFirst = onCommonGrid.filter((sh) => sh.wind == null || sh.solar == null || sh.solar >= sh.wind).length
  const commonTotal = onCommonGrid.length
  const commonWind = commonTotal - solarFirst
  const nativeTotal = techCount.solar + techCount.wind

  return (
    <div>
      <section className="shell pt-10 sm:pt-16">
        <div className="grid items-center gap-8 lg:grid-cols-[1fr_320px]">
          <div className="rise">
            <span className="chip">{ar ? 'شمس ورياح وماء، بأرقام محسوبة' : 'Solar, wind and water, with computed numbers'}</span>
            <h1 className="h-title mt-5">
              {ar ? 'أين تبني محطة شمسية أو ريحية، وكم تنتج، وكم توفّر؟' : 'Where to build a solar or wind plant, what it produces, what it saves'}
            </h1>
            <p className="muted mt-4 max-w-2xl text-base leading-relaxed sm:text-lg">
              {ar
                ? 'اختر مكانًا، وحدّد سعة المحطة، وسترى تكلفتها، والطاقة التي ستنتجها، والوقود الأحفوري الذي تستبدله، والانبعاثات التي تتجنّبها. الشمس والرياح تُقاسان لكل دولة ومنطقة، والمائية تُعرض بما تعتمده الدولة فعلًا. كل رقم محسوب من مصدر مفتوح ومكتوب بجانبه من أين جاء.'
                : 'Pick a place, set the plant size, and see what it costs, how much electricity it produces, how much fossil fuel it displaces, and how much CO2 it avoids. Solar and wind are measured for every country and area; hydro is shown as the share a country already uses. Every figure is computed from an open source, and the source is printed beside it.'}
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

      <section className="shell mt-6">
        <div className="card">
          <h2 className="text-sm font-semibold">{ar ? 'حالة الفحص' : 'Screening status'}</h2>
          {status.data ? (
            <>
              <p className="muted mt-1 text-xs leading-relaxed">
                {ar
                  ? `${formatNumber(status.data.published.length, 0, lang)} دولة منشورة. ${status.data.held_back.length === 0 ? 'لا توجد دولة موقوفة حاليًا.' : `${formatNumber(status.data.held_back.length, 0, lang)} دولة مُفحوصة وغير معروضة، والسبب مكتوب أمام كل واحدة.`}`
                  : `${formatNumber(status.data.published.length, 0, lang)} countries published. ${status.data.held_back.length === 0 ? 'No country is currently held back.' : `${formatNumber(status.data.held_back.length, 0, lang)} countries were screened and are not listed; the reason is written beside each.`}`}
              </p>
              {status.data.held_back.length > 0 ? (
                <ul className="mt-2 space-y-1 text-xs">
                  {status.data.held_back.map((h) => (
                    <li key={h.iso3} className="text-amber-200/80">
                      <span className="num">{h.iso3}</span> ·{' '}
                      {(h as { code?: string }).code === 'no_parcel'
                        ? (ar
                            ? 'لا توجد قطعة أرض تمرّ من الفحص عند شبكة ١.١ كم؛ تُعرض عند تشغيل شبكة أدق للجزر الصغيرة.'
                            : 'no parcel passes the screen at the 1.1 km grid; it will be listed when a finer grid is run for small islands.')
                        : h.reason}
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          ) : (
            <p className="muted mt-1 text-xs">{ar ? 'جارٍ التحميل' : 'Loading'}</p>
          )}
        </div>
      </section>

      <section className="shell mt-10">
        <div className="card">
          <h2 className="text-sm font-semibold">{ar ? 'كم دولة مرتّبة' : 'How many countries are ranked'}</h2>
          <p className="mt-2 text-2xl font-bold sm:text-3xl">
            {world.data
              ? (ar
                  ? `${formatNumber(commonTotal, 0, lang)} دولة ذات سيادة مرتّبة · ${formatNumber(solarFirst, 0, lang)} الشمس أولًا · ${formatNumber(commonWind, 0, lang)} الرياح أولًا`
                  : `${formatNumber(commonTotal, 0, lang)} sovereign states ranked · ${formatNumber(solarFirst, 0, lang)} solar-first · ${formatNumber(commonWind, 0, lang)} wind-first`)
              : '—'}
          </p>
          <p className="muted mt-2 text-xs leading-relaxed">
            {ar
              ? 'محسوبة على شبكة واحدة بدرجة واحدة، بحد ١٦ خلية أرضية داخل الدولة وكثافة كربون شبكة من Ember، والتقنيتان على الشبكة نفسها فالمجموعان قابلان للمقارنة.'
              : 'Counted on a common one-degree grid, at least 16 land cells inside the country and a non-null Ember grid intensity, both technologies on the same grid so the two totals are comparable.'}
          </p>
          <p className="muted mt-2 text-xs leading-relaxed text-white/50">
            {ar
              ? `${formatNumber(nativeTotal, 0, lang)} شكلًا قابلًا للترتيب بالحد نفسه على الشبكة الأصلية لكل تقنية، وغير قابل للمقارنة بين التقنيتين: شبكة الرياح أدقّ بنحو ثلاث مرات من شبكة الشمس، فالعدد يرفع نصيب الرياح.`
              : `${formatNumber(nativeTotal, 0, lang)} rankable shapes with the same threshold applied on each technology's native grid, not comparable across technologies: the wind grid is about three times finer than the solar grid, so that count overstates wind.`}
          </p>
        </div>
      </section>

      <section className="shell mt-6">
        <div className="grid gap-3 sm:grid-cols-3">
          <Link to="/map?tech=solar" className="card group py-4 hover:border-white/20">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">{t('score_solar')}</span>
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: '#fbbf24' }} />
            </div>
            <p className="num mt-2 text-2xl font-bold text-leaf-300">{world.data ? formatNumber(techCount.solar, 0, lang) : '—'}</p>
            <p className="muted mt-1 text-[11px]">{ar ? 'دولة الشمس فيها هي الأنسب' : 'countries where solar ranks first'}</p>
            {solarLead ? (
              <p className="mt-2 text-[11px] text-white/70">
                {ar ? 'الأقوى: ' : 'leading: '}
                {ar ? (solarLead.name_ar ?? solarLead.name_en) : solarLead.name_en}
                {solarLead.insolation !== null ? ` · ${formatNumber(solarLead.insolation, 0, lang)} kWh/m²/yr` : ''}
              </p>
            ) : null}
          </Link>

          <Link to="/map?tech=wind" className="card group py-4 hover:border-white/20">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">{t('score_wind')}</span>
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: '#2dd4bf' }} />
            </div>
            <p className="num mt-2 text-2xl font-bold text-teal-300">{world.data ? formatNumber(techCount.wind, 0, lang) : '—'}</p>
            <p className="muted mt-1 text-[11px]">{ar ? 'دولة الرياح فيها هي الأنسب' : 'countries where wind ranks first'}</p>
            {windLead ? (
              <p className="mt-2 text-[11px] text-white/70">
                {ar ? 'الأقوى: ' : 'leading: '}
                {ar ? (windLead.name_ar ?? windLead.name_en) : windLead.name_en}
                {windLead.score !== null ? ` · ${formatNumber(windLead.score, 0, lang)}/100` : ''}
              </p>
            ) : null}
          </Link>

          <Link to="/map" className="card group py-4 hover:border-white/20">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">{ar ? 'المائية (قائم)' : 'Hydro (existing)'}</span>
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: '#38bdf8' }} />
            </div>
            <p className="num mt-2 text-2xl font-bold text-sky-300">{world.data ? formatNumber(hydroCount, 0, lang) : '—'}</p>
            <p className="muted mt-1 text-[11px]">{ar ? 'دولة المائية فيها ٢٠٪ أو أكثر من الكهرباء' : 'countries where hydro is 20% or more of electricity'}</p>
            {hydroLeader ? (
              <p className="mt-2 text-[11px] text-white/70">
                {ar ? 'الأعلى: ' : 'highest: '}{hydroLeader.name} · {formatNumber(hydroLeader.share, 0, lang)}%
              </p>
            ) : null}
          </Link>
        </div>
        {/* The rule behind the three counters, in the page itself: a reader has to be able to see
            which countries 70 and 37 count, and that it is not the report's one-degree population. */}
        <p className="muted mt-3 text-[11px] leading-relaxed">
          {ar
            ? 'كل دولة تُحسب مرة واحدة، تحت موردها الأقوى. خلايا الشمس على شبكة ناسا بدرجة واحدة، وخلايا الرياح ٠٫٥°×٠٫٦٢٥°، ولا تُحسب الدولة إلا إذا وقع داخل حدودها ١٦ خلية على الأقل من التقنية التي تتفوّق فيها. الدول التي لا درجة لها لا تُحسب.'
            : 'Each country is counted once, under its stronger resource. Solar cells are 1° NASA POWER cells, wind cells are 0.5°×0.625°, and a country is counted only when at least 16 cells of its winning technology fall inside its border. Countries with no score are not counted.'}
        </p>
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
              fossilSharePct: fossil,
              cells: d.solar_cells,
            }}
          />
        ) : (
          <Skeleton className="h-72" />
        )}
      </section>

      <section className="shell mt-14">
        <div ref={topRef} className="reveal grid gap-8 lg:grid-cols-2">
          <div>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-2xl font-bold">{ar ? 'أقوى أماكن الشمس' : 'Strongest solar places'}</h2>
                <p className="muted mt-1 text-sm">
                  {ar ? 'مرتّبة بأفضل ٢٥٪ من مساحة كل دولة، لا بأفضل نقطة فيها.' : 'Ranked by the best 25% of each country\u2019s land, not its single best point.'}
                </p>
              </div>
              <Link to="/map?tech=solar" className="btn-ghost text-xs">{ar ? 'الخريطة' : 'Map'}</Link>
            </div>

            <ol className="mt-4 grid gap-2">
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

          <div>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-2xl font-bold">{ar ? 'أقوى أماكن الرياح' : 'Strongest wind places'}</h2>
                <p className="muted mt-1 text-sm">
                  {ar ? 'مرتّبة بأفضل ٢٥٪ من مساحة كل دولة، بسرعة رياح ٥٠ مترًا.' : 'Ranked by the best 25% of each country\u2019s land, at 50 m wind speed.'}
                </p>
              </div>
              <Link to="/map?tech=wind" className="btn-ghost text-xs">{ar ? 'الخريطة' : 'Map'}</Link>
            </div>

            <ol className="mt-4 grid gap-2">
              {(summary.data?.top.wind ?? []).map((c, i) => (
                <li key={c.iso}>
                  <Link to={`/country/${c.iso}`} className="card flex items-center justify-between gap-3 py-3 hover:border-white/15">
                    <span className="flex items-center gap-3">
                      <span className="num w-6 text-xs text-white/35">{i + 1}</span>
                      <span className="text-sm font-medium">{ar ? (c.name_ar ?? c.name_en) : c.name_en}</span>
                    </span>
                    <span className="num text-sm text-teal-300">
                      {c.score === null ? t('unavailable') : `${formatNumber(c.score, 0, lang)}/100`}
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </div>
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
