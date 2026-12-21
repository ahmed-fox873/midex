import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useI18n } from '../i18n'
import { formatDate, formatNumber, useCarbon, useCountries, useCountrySite, useRegions, useScreeningStatus, useScores, type Region } from '../lib/data'
import { PlantPlanner } from '../components/PlantPlanner'
import { SiteFinder } from '../components/SiteFinder'
import { HydroSection } from '../components/HydroSection'
import { CountrySearch } from '../components/CountrySearch'
import { Skeleton } from '../components/Skeleton'
import { SourceChip } from '../components/Provenance'
import { incomeLabel, regionLabel } from '../lib/labels'
import { fossilSharePct } from '../lib/value'

export function CountryPage() {
  const { iso3 } = useParams()
  const iso = (iso3 ?? '').toUpperCase()
  const { t, lang } = useI18n()
  const ar = lang === 'ar'
  const countries = useCountries()
  const scores = useScores()
  const carbon = useCarbon()
  const regionsFile = useRegions(iso)
  const site = useCountrySite(iso)
  const screening = useScreeningStatus()
  const held = (screening.data?.held_back ?? []).find((h) => h.iso3 === iso)

  const [picked, setPicked] = useState<Region | null>(null)
  const [q, setQ] = useState('')

  const country = countries.data?.find((c) => c.iso3 === iso)
  const score = scores.data?.countries[iso]
  const car = carbon.data?.countries[iso]
  const name = ar ? (country?.name_ar ?? country?.name_en ?? iso) : (country?.name_en ?? iso)

  const fossil = fossilSharePct(car?.mix)
  const solarQ = score?.solar?.best_quartile_score ?? null
  const windQ = score?.wind?.best_quartile_score ?? null
  const defaultRank: 'solar' | 'wind' = solarQ !== null && (windQ === null || solarQ >= windQ) ? 'solar' : 'wind'

  const regions = regionsFile.data?.regions ?? []
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const list = needle
      ? regions.filter((r) => `${r.name} ${r.name_ar ?? ''}`.toLowerCase().includes(needle))
      : regions
    return [...list].sort((a, b) => (b.solar_score ?? -1) - (a.solar_score ?? -1))
  }, [regions, q])

  const place = picked
    ? {
        iso3: iso,
        name: `${picked.name} · ${name}`,
        solarCf: picked.solar_cf,
        insolationKwhM2Year: picked.solar_insolation,
        gridIntensity: car?.intensity ?? null,
        carbonYear: car?.latest_year ?? null,
        fossilSharePct: fossil,
        cells: picked.solar_cells,
        note: picked.basis === 'nearest'
          ? (ar
              ? `هذه المنطقة أصغر من خلية NASA POWER، فالرقم مأخوذ من أقرب خلية على بعد ${picked.offset_km} كم خارج حدودها، وليس من داخلها.`
              : `This area is smaller than one NASA POWER cell, so the number comes from the nearest cell, ${picked.offset_km} km outside its boundary, not from inside it.`)
          : (ar
              ? `محسوب من ${picked.solar_cells} خلية NASA POWER مركزها داخل حدود المنطقة.`
              : `Computed from the ${picked.solar_cells} NASA POWER cells whose centres fall inside the boundary.`),
      }
    : {
        iso3: iso,
        name,
        solarCf: score?.solar?.cf_top_quartile ?? null,
        insolationKwhM2Year: score?.solar?.top_quartile_insolation_kwh_m2_year ?? null,
        gridIntensity: car?.intensity ?? null,
        carbonYear: car?.latest_year ?? null,
        fossilSharePct: fossil,
        cells: score?.solar?.cells ?? 0,
        note: ar ? 'رقم الدولة كلها. اختر منطقة بالأسفل لترى أرقامها هي.' : 'The whole country. Pick an area below to see that area\u2019s own numbers.',
      }

  return (
    <div className="shell py-8">
      <header className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="h-title text-3xl sm:text-4xl">{name}</h1>
          <p className="muted mt-2 text-sm">
            {[
              regionLabel(country?.region, ar),
              incomeLabel(country?.income, ar),
              ar ? country?.capital_ar : country?.capital,
            ].filter(Boolean).join(' · ')}
          </p>
          {site.data?.coverage?.physical_share != null ? (
            <p className="mt-2 max-w-2xl text-sm text-white/80">
              {ar
                ? `${formatNumber(site.data.coverage.physical_share, 1, lang)}% من الأراضي تمرّ من الفحص المادي؛ و${formatNumber(site.data.coverage.share ?? 0, 1, lang)}% منها أيضًا داخل مدى خط كهرباء مرسوم (${formatNumber(site.data.coverage.grid_reach_km ?? 67, 0, lang)} كم)، عبر ${formatNumber(site.data.block_total ?? 0, 0, lang)} موقعًا.`
                : `${formatNumber(site.data.coverage.physical_share, 1, lang)}% of the land passes the physical screen; ${formatNumber(site.data.coverage.share ?? 0, 1, lang)}% also lies within reach of a mapped power line (${formatNumber(site.data.coverage.grid_reach_km ?? 67, 0, lang)} km), across ${formatNumber(site.data.block_total ?? 0, 0, lang)} sites.`}
            </p>
          ) : null}
          {score?.solar && score.solar.cells < 16 ? (
            <p className="mt-1 text-[11px] text-amber-200/70">
              {ar
                ? `الرقم الوطني مبني على ${formatNumber(score.solar.cells, 0, lang)} خلية من NASA POWER فقط (القاعدة ١٦ خلية)، فاقرأه كمؤشر لا كمتوسط وطني.`
                : `The country figure rests on ${formatNumber(score.solar.cells, 0, lang)} NASA POWER cells only (the rule is 16), so read it as an indicator, not a national average.`}
            </p>
          ) : null}
          {site.data?.meta?.tiles != null ? (
            <p className="mt-1 text-[11px] text-leaf-300/80">
              {ar
                ? `مُفحوصة: تغطية التضاريس كاملة، ${formatNumber(site.data.meta.tiles, 0, lang)} من ${formatNumber(site.data.meta.tiles_needed ?? site.data.meta.tiles, 0, lang)} مربّعًا عند المستوى ${site.data.meta.terrain_zoom ?? 9}.`
                : `Screened: terrain coverage complete, ${formatNumber(site.data.meta.tiles, 0, lang)} of ${formatNumber(site.data.meta.tiles_needed ?? site.data.meta.tiles, 0, lang)} tiles at zoom ${site.data.meta.terrain_zoom ?? 9}.`}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <SourceChip source="NASA POWER" period="2001–2025" kind="reanalysis" href="https://power.larc.nasa.gov/" />
          <SourceChip source="Natural Earth" period="admin-1" kind="reported" href="https://www.naturalearthdata.com/" />
          {car ? <SourceChip source="Ember" period={String(car.latest_year)} kind="reported" href="https://ember-energy.org/data/yearly-electricity-data/" /> : null}
        </div>
      </header>

      {held ? (
        <div className="card mt-6 border-amber-300/25 bg-amber-300/5">
          <p className="text-sm leading-relaxed">
            {ar
              ? `${name} مُفحوصة، لكن لا توجد فيها قطعة أرض تمرّ من الفحص عند شبكة ١.١ كم، لذلك لا تُعرض قطع فيها. السبب أن الجزر الصغيرة لا تحتوي على مربّع كامل من الخلايا الناجحة. ستُعرض عند تشغيل شبكة أدق للجزر الصغيرة.`
              : `${name} was screened, but no parcel passes the screen at the 1.1 km grid, so no parcels are shown. On a small island there is no full block of passing cells left after the built-up, farmland and protected areas are removed. It will be listed when a finer grid is run for small islands.`}
          </p>
        </div>
      ) : null}

      <div className="mt-6 grid gap-4 lg:grid-cols-[340px_1fr]">
        <aside className="space-y-3">
          {!regionsFile.loading && regions.length === 0 ? (
            <div className="card">
              <h2 className="text-base font-semibold">{ar ? 'مناطق الدولة' : 'Areas of the country'}</h2>
              <p className="muted mt-1 text-[11px] leading-relaxed">
                {ar
                  ? 'لا توجد مناطق معروضة: التقسيمات الإدارية لهذه الدولة غير منشورة في مصدر الحدود الذي يستخدمه هذا الموقع، فالأرقام أعلاه على مستوى الدولة فقط.'
                  : 'No areas are shown: the administrative divisions for this country are not published in the boundary source this site uses, so the figures above are country-level only.'}
              </p>
            </div>
          ) : null}
          <div className={regions.length ? 'card' : 'card hidden'}>
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-base font-semibold">{ar ? 'مناطق الدولة' : 'Areas of the country'}</h2>
              <span className="text-[11px] text-white/40">{regions.length || '—'}</span>
            </div>
            <p className="muted mt-1 text-[11px] leading-relaxed">
              {ar
                ? 'اختر منطقة لترى تكلفة المحطة فيها وطاقتها ووقودها المُستبدَل وانبعاثاتها. الأرقام محسوبة من خلايا NASA POWER بدرجة واحدة، أي نحو ١١٠ كم للخلية، فهي متوسط إقليمي وليست قطعة أرض بعينها.'
                : 'Pick an area to see its plant cost, output, displaced fuel and avoided emissions. Numbers are computed from NASA POWER\u2019s one-degree cells, about 110 km each, so they are a regional average, not one plot.'}
            </p>
            <label className="sr-only" htmlFor="region-search">{ar ? 'ابحث عن منطقة' : 'Search an area'}</label>
            <input
              id="region-search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={ar ? 'ابحث عن منطقة' : 'Search an area'}
              className="mt-3 w-full rounded-xl border border-white/12 bg-white/5 px-3 py-2 text-sm outline-none placeholder:text-white/30 focus:border-leaf-400/60"
            />
            <ul className="mt-2 max-h-[420px] space-y-1 overflow-y-auto pe-1">
              <li>
                <button
                  onClick={() => setPicked(null)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-start text-xs ${picked === null ? 'bg-white/10' : 'hover:bg-white/5'}`}
                >
                  <span>{ar ? 'الدولة كلها' : 'The whole country'}</span>
                  <span className="num text-white/50">{score?.solar?.best_quartile_score ?? '—'}</span>
                </button>
              </li>
              {regionsFile.loading ? (
                <li className="px-2 py-3"><Skeleton className="h-6" /></li>
              ) : shown.length ? (
                shown.map((r) => (
                  <li key={r.id}>
                    <button
                      onClick={() => setPicked(r)}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-start text-xs ${picked?.id === r.id ? 'bg-white/10' : 'hover:bg-white/5'}`}
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate">{ar ? (r.name_ar ?? r.name) : r.name}</span>
                        {r.basis === 'nearest' ? <span className="text-[10px] text-amber-200/60">*</span> : null}
                      </span>
                      <span className="num shrink-0 text-white/50">
                        {r.solar_score === null ? t('unavailable') : formatNumber(r.solar_score, 0, lang)}
                      </span>
                    </button>
                  </li>
                ))
              ) : (
                <li className="muted px-2 py-3 text-xs">{ar ? 'لا توجد منطقة بهذا الاسم' : 'No area matches that name'}</li>
              )}
            </ul>
            {regions.some((r) => r.basis === 'nearest') ? (
              <p className="muted mt-2 text-[10px] leading-relaxed text-amber-200/50">
                {ar
                  ? '* منطقة أصغر من خلية واحدة: الرقم من أقرب خلية خارج حدودها، ومكتوب بجانبه بُعدها.'
                  : '* an area smaller than one cell: the number comes from the nearest cell outside its boundary, and the distance is stated.'}
              </p>
            ) : null}
          </div>
        </aside>

        <div>
          {scores.loading ? <Skeleton className="h-72" /> : <PlantPlanner place={place} />}
        </div>
      </div>

      <SiteFinder iso3={iso} gridIntensity={car?.intensity ?? null} fossilSharePct={fossil} defaultRank={defaultRank} />

      <HydroSection iso3={iso} />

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
          ? 'المناطق هي التقسيم الإداري الأول من Natural Earth. المورد يُحسب من خلايا NASA POWER التي يقع مركزها داخل حدود المنطقة، ويُقاس على أفضل ٢٥٪ من مساحتها. التكلفة من مدخلات IRENA، والانبعاثات من كثافة كربون شبكة الدولة. هذه ليست دراسة جدوى لموقع بعينه، ولا تشمل الشبكة أو الطرق أو الأرض أو التصاريح.'
          : 'Areas are the first-level administrative divisions from Natural Earth. The resource is computed from the NASA POWER cells whose centres fall inside the boundary, over the best 25% of the area. Cost comes from IRENA inputs, emissions from the country\u2019s grid carbon intensity. This is not a feasibility study for one exact site, and it does not include the grid, roads, land or permits.'}
      </p>

      {regionsFile.data ? (
        <p className="muted mt-2 text-[11px]">{regionsFile.data.meta.boundaries} · {regionsFile.data.meta.grid}</p>
      ) : null}

      {carbon.data && (
        <p className="muted mt-4 text-xs">{t('last_updated')}: {formatDate(carbon.data.meta.fetched_at, lang)}</p>
      )}
    </div>
  )
}
