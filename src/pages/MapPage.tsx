import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'
import { asset, formatNumber, useSiteIndex } from '../lib/data'
import { SourceChip } from '../components/Provenance'
import { Skeleton } from '../components/Skeleton'
import { WorldMap, type Mark } from '../components/WorldMap'
import { MapBoundary } from '../components/MapBoundary'
import { Legend } from '../components/Legend'
import { MapLegend } from '../components/MapLegend'
import { plantOutcome, solarCf, type Tech } from '../lib/plant'
import { capacityFactor } from '../lib/wind'

type Shape = {
  iso: string; name_en: string; name_ar: string | null; d: string
  solar: number | null; wind: number | null; solar_cells: number; wind_cells: number
  solar_insolation: number | null
  wind_50m?: number | null
  solar_cf: number | null; wind_cf: number | null; hydro_share: number | null
  best: Tech | null; best_score: number | null
  carbon_intensity: number | null; carbon_year: number | null
  rankable: boolean; sovereign: string
}
type WorldFile = { width: number; height: number; meta: { source: string; scores: { method_version: string; grid_date: string; generated_at?: string } }; shapes: Shape[] }

const TECH_COLOR: Record<Tech, string> = { solar: '#fbbf24', wind: '#2dd4bf', hydro: '#38bdf8' }
const SUITABILITY = ['#b91c1c', '#ea580c', '#eab308', '#84cc16', '#16a34a']

/** One plant size for a mark, so every mark's numbers are the same kind of number. */
const MARK_MW = 50

export function MapPage() {
  const { t, lang } = useI18n()
  const ar = lang === 'ar'
  const [world, setWorld] = useState<WorldFile | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tech, setTech] = useState<'all' | 'solar' | 'wind'>(() => {
    const fromUrl = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('tech') : null
    return fromUrl === 'wind' || fromUrl === 'solar' ? (fromUrl as 'solar' | 'wind') : 'all'
  })
  const [selected, setSelected] = useState<Shape | null>(null)
  const [mark, setMark] = useState<Mark | null>(null)
  // the marks are the map; the network is there when you want it, not by default
  const [layers, setLayers] = useState({ grid: false, roads: false, cities: true })
  const [capacityMw, setCapacityMw] = useState(50)
  const sites = useSiteIndex()
  const ready = (iso: string) => Boolean(sites.data?.countries?.[iso])

  useEffect(() => {
    fetch(asset('data/world.json'), { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: WorldFile) => setWorld(d))
      .catch((e: Error) => setError(e.message))
  }, [])

  const name = (s: Shape) => (ar && s.name_ar ? s.name_ar : s.name_en)

  const selectIso = (iso: string) => {
    if (!world) return
    setSelected(world.shapes.find((s) => s.iso === iso) ?? null)
    setMark(null)
  }

  const markCountry = mark?.iso ? world?.shapes.find((s) => s.iso === mark.iso) ?? null : null

  /** A mark is a measured cell: what a plant built there would cost and deliver, from the same model
   *  the country pages use, so a mark and a country card cannot disagree. */
  const markNumbers = (() => {
    if (!mark) return null
    const cf = mark.tech === 'solar' ? solarCf(mark.value) : capacityFactor(mark.value)
    if (!(cf > 0)) return null
    const out = plantOutcome({
      tech: mark.tech,
      capacityMw: MARK_MW,
      capacityFactor: cf,
      iso3: markCountry?.iso ?? '',
      gridIntensity: markCountry?.carbon_intensity ?? null,
    })
    return { cf, out }
  })()

  const selectedTech: Tech | null = selected?.best ?? null
  const selectedCf = selected
    ? selectedTech === 'solar' ? selected.solar_cf : selectedTech === 'wind' ? selected.wind_cf : null
    : null
  const outcome = selected && selectedTech
    ? plantOutcome({
        tech: selectedTech,
        capacityMw,
        capacityFactor: selectedCf,
        iso3: selected.iso,
        gridIntensity: selected.carbon_intensity,
      })
    : null

  return (
    <div className="shell py-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="h-title text-3xl sm:text-4xl">{ar ? 'خريطة المواقع المرشحة' : 'Candidate areas'}</h1>
          <p className="muted mt-2 max-w-2xl text-sm leading-relaxed">
            {ar
              ? 'كل علامة خلية قيست من ناسا: لونها مدى ملاءمتها، وحلقتها نوع التقنية. اضغط أي علامة لترى تكلفة محطة هناك، وكهرباءها، والوقود المُستبدَل، والانبعاثات المتجنَّبة.'
              : 'Each mark is a measured cell: its colour is how suitable it is, its ring is the technology. Tap a mark to see what a plant there would cost, generate, and avoid in fuel and emissions.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {([['all', ar ? 'الكل' : 'All'], ['solar', t('score_solar')], ['wind', t('score_wind')]] as ['all' | 'solar' | 'wind', string][]).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTech(k)}
              className={`rounded-xl px-3 py-2 text-xs font-medium transition sm:text-sm ${tech === k ? 'bg-leaf-400 text-forest-950' : 'border border-white/12 text-white/70 hover:bg-white/5'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {error ? <p className="mt-6 text-sm text-red-300">{error}</p> : null}

      <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="card">
          {!world ? (
            <Skeleton className="h-80" />
          ) : (
            <MapBoundary note={<p className="muted px-3 py-6 text-xs">{ar ? 'الخريطة لا تُرسم على هذا الجهاز (WebGL غير متاح). اختر دولة من البحث في الصفحة الرئيسية لترى أرقامها.' : 'The map cannot be drawn on this device (WebGL is unavailable). Pick a country from the search on the home page to see its numbers.'}</p>}><WorldMap
              tech={tech}
              layers={layers}
              selectedIso={selected?.iso ?? null}
              ar={ar}
              onSelectCountry={selectIso}
              onPickMark={(m) => { setMark(m); setSelected(null) }}
            /></MapBoundary>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {([['grid', ar ? 'الشبكة' : 'Grid'], ['roads', ar ? 'الطرق' : 'Roads'], ['cities', ar ? 'المدن' : 'Cities']] as ['grid' | 'roads' | 'cities', string][]).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setLayers((s2) => ({ ...s2, [k]: !s2[k] }))}
                className={`rounded-lg px-2.5 py-1 text-[11px] ${layers[k] ? 'bg-leaf-400/20 text-leaf-200' : 'border border-white/12 text-white/50'}`}
              >
                {label}
              </button>
            ))}
            <span className="ms-1 text-[10px] text-white/40">{ar ? 'تظهر عند التقريب على دولة' : 'appear when you zoom into a country'}</span>
          </div>

          <MapLegend scope="world" />
          <Legend />

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="flex items-center gap-2" dir="ltr">
                <span className="text-white/45">{ar ? 'أقل' : 'least'}</span>
                <span className="h-2 w-28 rounded-full" style={{ background: `linear-gradient(90deg, ${SUITABILITY.join(',')})` }} />
                <span className="text-white/45">{ar ? 'أفضل' : 'best'}</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: '#eab308', boxShadow: '0 0 0 1.5px #fbbf24' }} />
                {t('score_solar')}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: '#eab308', boxShadow: '0 0 0 1.5px #2dd4bf' }} />
                {t('score_wind')}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <SourceChip source="NASA POWER" period="2001–2025" kind="reanalysis" href="https://power.larc.nasa.gov/" />
              <SourceChip source="Ember" period="2025" kind="reported" href="https://ember-energy.org/data/yearly-electricity-data/" />
            </div>
          </div>
        </div>

        <aside className="space-y-4">
          {mark ? (
            <div className="card">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold">
                    {markCountry ? name(markCountry) : (ar ? 'موقع مرشح' : 'Candidate site')}
                  </h2>
                  <p className="num text-xs text-white/55" dir="ltr">{mark.lat.toFixed(1)}, {mark.lon.toFixed(1)}</p>
                </div>
                <button onClick={() => setMark(null)} className="btn-ghost text-[11px]">{ar ? 'إغلاق' : 'Close'}</button>
              </div>
              <p className="muted mt-2 text-xs">
                {mark.tech === 'solar' ? t('score_solar') : t('score_wind')} · {ar ? 'الملاءمة' : 'suitability'} {formatNumber(mark.score, 0, lang)}/100 ·{' '}
                {mark.tech === 'solar'
                  ? `${formatNumber(mark.value, 1, lang)} kWh/m²/d`
                  : `${formatNumber(mark.value, 1, lang)} m/s`}
              </p>
              {markNumbers?.out ? (
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                  <div><dt className="text-white/45">{ar ? 'التكلفة' : 'cost'} ({MARK_MW} MW)</dt><dd className="num font-semibold">{formatNumber(markNumbers.out.capexUsdM, 1, lang)} M$</dd></div>
                  <div><dt className="text-white/45">LCOE</dt><dd className="num font-semibold">{formatNumber(markNumbers.out.lcoeUsdPerMwh, 1, lang)} $/MWh</dd></div>
                  <div><dt className="text-white/45">{ar ? 'الطاقة' : 'energy'}</dt><dd className="num font-semibold">{formatNumber(markNumbers.out.annualGwh, 0, lang)} GWh</dd></div>
                  <div><dt className="text-white/45">{ar ? 'وقود مُستبدَل' : 'fuel'}</dt><dd className="num font-semibold">{formatNumber(markNumbers.out.barrelsYear / 1000, 1, lang)}k bbl</dd></div>
                  <div className="col-span-2"><dt className="text-white/45">{ar ? 'انبعاثات متجنَّبة سنويًا' : 'avoided emissions a year'}</dt><dd className="num font-semibold text-leaf-300">{markNumbers.out.avoidedTYear === null ? t('unavailable') : `${formatNumber(markNumbers.out.avoidedTYear, 0, lang)} tCO₂`}</dd></div>
                </dl>
              ) : (
                <p className="muted mt-3 text-xs">{t('unavailable')}</p>
              )}
              {markCountry ? (
                <Link to={`/country/${markCountry.iso}`} className="btn-ghost mt-3 inline-block text-[11px]">{ar ? 'صفحة الدولة' : 'Country page'}</Link>
              ) : null}
            </div>
          ) : selected ? (
            <div className="card">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold">{name(selected)}</h2>
                  <p className="muted text-xs">
                    {(() => {
                      const cells = selected.best === 'solar' ? selected.solar_cells : selected.best === 'wind' ? selected.wind_cells : 0
                      if (!selected.best || (selected.best !== 'hydro' && cells < 16)) return t('unavailable')
                      return `${ar ? 'أنسب تقنية' : 'best technology'}: ${selected.best === 'solar' ? t('score_solar') : selected.best === 'wind' ? t('score_wind') : (ar ? 'مائي' : 'hydro')}`
                    })()}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <Link to={`/country/${selected.iso}`} className="btn-ghost text-[11px]">{ar ? 'التفاصيل' : 'Details'}</Link>
                  <span className={`text-[10px] ${ready(selected.iso) ? 'text-leaf-300' : 'text-white/40'}`}>
                    {ready(selected.iso) ? (ar ? 'قطع الأرض جاهزة' : 'parcels ready') : (ar ? 'قطع الأرض قيد التنفيذ' : 'parcels in progress')}
                  </span>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                {[10, 50, 100, 200].map((mw) => (
                  <button
                    key={mw}
                    onClick={() => setCapacityMw(mw)}
                    className={`rounded-lg px-2 py-1 text-[11px] ${capacityMw === mw ? 'bg-leaf-400 text-forest-950' : 'border border-white/12 text-white/60'}`}
                  >
                    {mw} MW
                  </button>
                ))}
              </div>

              {selected.best === 'hydro' ? (
                <p className="muted mt-3 text-xs leading-relaxed">
                  {ar
                    ? `هذه الدولة تعتمد على الطاقة المائية فعليًا: ${formatNumber(selected.hydro_share ?? 0, 1, lang)}% من كهربائها. الخريطة تُظهر القائم، وليست تقديرًا لإمكانات مواقع جديدة.`
                    : `This country already runs on hydro: ${formatNumber(selected.hydro_share ?? 0, 1, lang)}% of its electricity. The map shows what exists, not a potential estimate for new sites.`}
                </p>
              ) : outcome ? (
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                  <div><dt className="text-white/45">{ar ? 'التكلفة' : 'cost'}</dt><dd className="num font-semibold">{formatNumber(outcome.capexUsdM, 1, lang)} M$</dd></div>
                  <div><dt className="text-white/45">LCOE</dt><dd className="num font-semibold">{formatNumber(outcome.lcoeUsdPerMwh, 1, lang)} $/MWh</dd></div>
                  <div><dt className="text-white/45">{ar ? 'الطاقة' : 'energy'}</dt><dd className="num font-semibold">{formatNumber(outcome.annualGwh, 0, lang)} GWh</dd></div>
                  <div><dt className="text-white/45">{ar ? 'وقود مُستبدَل' : 'fuel'}</dt><dd className="num font-semibold">{formatNumber(outcome.barrelsYear / 1000, 1, lang)}k bbl</dd></div>
                  <div className="col-span-2"><dt className="text-white/45">{ar ? 'انبعاثات متجنَّبة سنويًا' : 'avoided emissions a year'}</dt><dd className="num font-semibold text-leaf-300">{outcome.avoidedTYear === null ? t('unavailable') : `${formatNumber(outcome.avoidedTYear, 0, lang)} tCO₂`}</dd></div>
                </dl>
              ) : (
                <p className="muted mt-3 text-xs">{t('unavailable')}</p>
              )}
            </div>
          ) : (
            <div className="card">
              <h2 className="text-lg font-semibold">{ar ? 'اضغط أي علامة' : 'Tap a mark'}</h2>
              <p className="muted mt-1 text-xs leading-relaxed">
                {ar
                  ? 'كل علامة خلية قيست: اضغطها لترى تكلفة محطة هناك، وطاقتها، والوقود المُستبدَل، والانبعاثات المتجنَّبة.'
                  : 'Each mark is a measured cell: tap it for a plant’s cost there, its output, the fuel it displaces and the emissions it avoids.'}
              </p>
            </div>
          )}

          <div className="glass rounded-2xl p-4">
            <h3 className="text-xs font-semibold">{ar ? 'ما لا تشمله الخريطة' : 'What the map does not cover'}</h3>
            <ul className="muted mt-2 space-y-1.5 text-[11px] leading-relaxed">
              <li>
                {ar
                  ? 'المائية: تُعرض نسبة الكهرباء المائية القائمة فقط (Ember)، لا إمكانات مواقع جديدة.'
                  : 'Hydro: only the existing hydro share of electricity is shown (Ember), not potential for new sites.'}
              </li>
              <li>
                {ar
                  ? 'الملاءمة هنا مبنية على المورد فقط: ليست دراسة جدوى، ولا تشمل الشبكة أو الطرق أو الأرض أو التصاريح.'
                  : 'Suitability here is resource-based only: not a feasibility study, and it does not include the grid, roads, land or permits.'}
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  )
}
