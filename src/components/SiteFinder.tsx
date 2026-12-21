import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n'
import { asset, formatNumber } from '../lib/data'
import { plantOutcome, solarCf, type Tech } from '../lib/plant'
import { capacityFactor } from '../lib/wind'
import { FOSSIL_BENCHMARK, displacedValue } from '../lib/value'
import { SourceChip } from './Provenance'
import { parcelReason } from '../lib/parcel'
import { Legend } from './Legend'
import { MapLegend } from './MapLegend'
import { MapBoundary } from './MapBoundary'
// the map carries the whole map engine; it is fetched as its own chunk so the numbers arrive first
/** Mounts children only when they are about to be seen: the map engine is the largest thing on the
 *  page and there is no reason to fetch it for a reader who never scrolls to the map. */
function InView({ children, className }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || seen) return
    if (typeof IntersectionObserver === 'undefined') { setSeen(true); return }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setSeen(true); io.disconnect() }
    }, { rootMargin: '400px' })
    io.observe(el)
    return () => io.disconnect()
  }, [seen])
  return <div ref={ref} className={className}>{seen ? children : <div className="h-64 animate-pulse rounded-xl bg-white/5" />}</div>
}

const CountryMap = lazy(() =>
  import('./CountryMap').then((m) => ({ default: m.CountryMap as unknown as React.ComponentType<Record<string, unknown>> })),
)

type Block = { lon: number; lat: number; area_km2: number; ghi_daily: number | null; wind_ms?: number | null; grid_km: number | null; grid_kv: number | null; grid_class: string | null; road_km: number | null; city_km: number | null; penalty: number | null; score: number | null }
type Sites = {
  meta: { country: string; grid_km: number; generated_at: string; constraints: string[]; tiles?: number; tiles_needed?: number; terrain_zoom?: number }
  coverage: { land_cells: number; suitable_cells: number; share: number | null; physical_cells?: number; physical_share?: number | null; grid_reach_km?: number }
  outline: { path: string | null; width: number; height: number }
  bbox: [number, number, number, number]
  blocks: Block[]
  block_total: number
}

const MW_PER_KM2 = 10

type Layers = {
  meta: { country: string; source: string; generated_at: string; extract_date?: string }
  lines: { p: [number, number][]; v: number | null }[]
  substations: [number, number, number | null][]
  roads: { p: [number, number][]; k: string | null }[]
  cities: [number, number, string, string, string?][]
}

/** Voltage classes, so a 400 kV line and a 66 kV line cannot look alike. */
const VOLT_COLOR = (v: number | null) => (v === null ? '#7c8a85' : v >= 300 ? '#fbbf24' : v >= 100 ? '#2dd4bf' : '#94a3b8')

export function SiteFinder({ iso3, gridIntensity, fossilSharePct, defaultRank = 'solar' }: {
  iso3: string
  gridIntensity: number | null
  fossilSharePct: number | null
  defaultRank?: 'solar' | 'wind'
}) {
  const { t, lang } = useI18n()
  const ar = lang === 'ar'
  const [data, setData] = useState<Sites | null>(null)
  const [missing, setMissing] = useState(false)
  const [activeBlock, setActiveBlock] = useState<Block | null>(null)
  const [layers, setLayers] = useState<Layers | null>(null)
  // null means "follow the country's stronger resource", so the choice survives the moment the
  // scores arrive without freezing on whatever was known at first render
  const [rankChoice, setRankChoice] = useState<'solar' | 'wind' | null>(null)
  const rankBy = rankChoice ?? defaultRank
  const [show, setShow] = useState({ grid: true, roads: false, cities: true })
  const [hasHydro, setHasHydro] = useState(false)
  const [view, setView] = useState<[number, number, number, number] | null>(null)

  useEffect(() => {
    let alive = true
    fetch(asset(`data/layers/${iso3}.json`), { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: Layers) => { if (alive) setLayers(d) })
      .catch(() => { if (alive) setLayers(null) })
    return () => { alive = false }
  }, [iso3])

  useEffect(() => {
    let alive = true
    // default cache policy: 'no-cache' forced a revalidation of the parcel file on every visit, which
    // is most of what made a country page feel slow on a phone
    fetch(asset(`data/sites/${iso3}.json`))
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: Sites) => { if (alive) setData(d) })
      .catch(() => { if (alive) setMissing(true) })
    return () => { alive = false }
  }, [iso3])

  if (missing) {
    return (
      <section className="mt-8">
        <div className="card">
          <h2 className="text-lg font-semibold">{ar ? 'أراضي مرشحة للبناء' : 'Candidate land'}</h2>
          <p className="muted mt-2 max-w-2xl text-xs leading-relaxed">
            {ar
              ? 'تحليل قطع الأرض لهذه الدولة لسه بيتعمل. الأرقام فوق على مستوى الدولة والمناطق، وأول ما التحليل يخلص هيظهر هنا مكان هذه الملاحظة: خريطة القطع وقائمتها وأرقامها.'
              : 'Parcel-level screening for this country is still being built. The figures above are country and area level; when the screening finishes, the parcel map and its list appear here in place of this note.'}
          </p>
        </div>
      </section>
    )
  }
  if (!data) return null

  // The stored score is the solar one, built in the pipeline as 60% resource + 40% access. The wind
  // score is the same shape with the wind resource in the same slot, computed here from the wind
  // speed and access terms the parcel already carries, so switching technology re-ranks the same
  // screened land and changes nothing else.
  const VOLTAGE_FACTOR: Record<string, number> = { hv: 0.95, mv: 0.6, lv: 0.35, unknown: 0.75 }
  const windResource = (ms: number) => Math.max(0, Math.min(1, (ms - 4.0) / (9.0 - 4.0)))
  const accessOf = (b: Block) => Math.exp(-(b.penalty ?? 0) / 30) * (VOLTAGE_FACTOR[b.grid_class ?? 'unknown'] ?? 0.75)
  const rankScoreOf = (b: Block): number | null => {
    if (rankBy === 'solar') return b.score
    if (typeof b.wind_ms !== 'number' || !Number.isFinite(b.wind_ms)) return null
    return Math.round(100 * (0.6 * windResource(b.wind_ms) + 0.4 * accessOf(b)) * 10) / 10
  }
  // how many of the drawn parcels the reader is actually looking at, so a sparse view can be
  // explained with a number instead of leaving them to guess that the layer failed
  const viewCount = view && data
    ? data.blocks.filter((b) => b.lon >= view[0] && b.lon <= view[2] && b.lat >= view[1] && b.lat <= view[3]).length
    : null
  // one site per half-degree bin, so the list shows different parts of the country rather than
  // ten neighbouring blocks that share the same one-degree value
  const seen = new Set<string>()
  const top = data.blocks
    .map((b) => ({ b, rank: rankScoreOf(b) }))
    .filter((x): x is { b: Block; rank: number } => x.rank !== null)
    .sort((x, y) => y.rank - x.rank)
    .filter(({ b }) => {
      const key = `${Math.round(b.lat * 2)}:${Math.round(b.lon * 2)}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, 10)
  /** A parcel is labelled with a technology only when both resources are known, and the label is the
   *  cheaper of the two at that parcel, so the card's cost and its technology always agree. */
  const optionsOf = (b: Block) => {
    if (typeof b.wind_ms !== 'number' || b.ghi_daily === null) return null
    const cfSolar = solarCf(b.ghi_daily)
    const cfWind = capacityFactor(b.wind_ms)
    if (!(cfSolar > 0) || !(cfWind > 0)) return null
    const capacityMw = Math.round(b.area_km2 * MW_PER_KM2)
    const solar = plantOutcome({ tech: 'solar', capacityMw, capacityFactor: cfSolar, iso3, gridIntensity })
    const wind = plantOutcome({ tech: 'wind', capacityMw, capacityFactor: cfWind, iso3, gridIntensity })
    if (!solar || !wind) return null
    const cheaper = wind.lcoeUsdPerMwh < solar.lcoeUsdPerMwh ? { tech: 'wind' as Tech, cf: cfWind, out: wind } : { tech: 'solar' as Tech, cf: cfSolar, out: solar }
    return { solar, wind, cheaper, capacityMw }
  }
  /** A distance the card prints. A line that crosses the parcel reads as a fraction under the display
   *  precision, so it says "<0.1 km" instead of a 0.0 that looks like a placeholder. */
  // A distance the card prints. The unit stays Latin and the whole value is rendered as one isolated
  // left-to-right run, so Arabic text around it cannot reorder the digits and the unit.
  const kmLabel = (v: number | null) => v === null
    ? t('unavailable')
    : v < 0.05
      ? '<0.1 km'
      : `${formatNumber(v, 1, 'en')} km`

  /** The nearest city the layer file knows, so a parcel card can name a place and not only a point. */
  const placeOf = (b: Block): { name: string; km: number } | null => {
    let best: { name: string; km: number } | null = null
    for (const [lon, lat, city, , cityAr] of layers?.cities ?? []) {
      // the Arabic page names the place in Arabic when the node carries a name:ar tag, and keeps the
      // local name when it does not rather than inventing a transliteration
      const latin = (city || '').replace(/[\u0600-\u06FF\u0750-\u077F]+[\s،,·]*/g, '').trim()
      const label = ar ? (cityAr || city) : (latin || city)
      if (!label) continue
      const km = Math.hypot((lon - b.lon) * 111.32 * Math.cos((b.lat * Math.PI) / 180), (lat - b.lat) * 110.57)
      if (!best || km < best.km) best = { name: label, km }
    }
    return best
  }
  const techOf = (b: Block) => {
    const o = optionsOf(b)
    return o ? { tech: o.cheaper.tech, cf: o.cheaper.cf } : null
  }
  const outcomeOf = (b: Block) => optionsOf(b)?.cheaper.out ?? null

  return (
    <section className="mt-8">
      <div className="card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{ar ? 'أراضي مرشحة للبناء' : 'Candidate land'}</h2>
            <p className="muted mt-1 max-w-2xl text-xs leading-relaxed">
              {ar
                ? `شبكة بخلية ${data.meta.grid_km} كم، بعد استبعاد الماء والعمران والزراعة والمحميات والمنحدرات فوق ٥٪. ${formatNumber(data.coverage.physical_share ?? data.coverage.share ?? 0, 1, lang)}% من الأراضي تمرّ من الفحص المادي (التضاريس والاستبعادات والانحدار)؛ و${formatNumber(data.coverage.share ?? 0, 1, lang)}% منها أيضًا داخل مدى خط كهرباء مرسوم، عبر ${formatNumber(data.block_total, 0, lang)} موقعًا بحجم ${formatNumber(top[0]?.b.area_km2 ?? 0, 0, lang)} كم². الترتيب = ٦٠٪ ${rankBy === 'solar' ? 'قوة الشمس' : 'قوة الرياح عند ٥٠ مترًا'} + ٤٠٪ سهولة الوصول (شبكة، طريق، مدينة).`
                : `A ${data.meta.grid_km} km grid after excluding water, built-up land, farmland, protected areas and slopes over 5%. ${formatNumber(data.coverage.physical_share ?? data.coverage.share ?? 0, 1, lang)}% of the land passes the physical screen (terrain, exclusions, slope); ${formatNumber(data.coverage.share ?? 0, 1, lang)}% also lies within reach of a mapped power line, across ${formatNumber(data.block_total, 0, lang)} of them at ${formatNumber(top[0]?.b.area_km2 ?? 0, 0, lang)} km². Ranking = 60% ${rankBy === 'solar' ? 'sunshine' : 'wind at 50 m'} + 40% access (grid, road, city). A missing mapped line does not prove there is no grid.`}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-white/40">{ar ? 'رتّب حسب' : 'rank by'}</span>
              {(['solar', 'wind'] as const).map((k) => (
                <button
                  key={k}
                  onClick={() => setRankChoice(k)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium ${rankBy === k ? 'bg-leaf-400 text-forest-950' : 'border border-white/12 text-white/60'}`}
                >
                  {k === 'solar' ? t('score_solar') : t('score_wind')}
                </button>
              ))}
            </div>
            {rankBy === 'wind' ? (
              <p className="muted mt-1 text-[11px] leading-relaxed text-amber-200/60">
                {ar
                  ? 'نفس الأرض التي مرّت من الفحص، مرتّبة بقوة الرياح؛ حد الانحدار ٥٪ وُضع للشمس وهو متحفظ للرياح.'
                  : 'The same screened land, ranked by wind. The 5% slope limit was set for solar and is conservative for wind.'}
              </p>
            ) : null}
            <p className="mt-1 text-[11px] text-leaf-300/80">
              {ar
                ? `مُفحوصة: تغطية التضاريس كاملة، ${formatNumber(data.meta.tiles ?? 0, 0, lang)} من ${formatNumber(data.meta.tiles_needed ?? data.meta.tiles ?? 0, 0, lang)} مربّعًا عند المستوى ${data.meta.terrain_zoom ?? 9}.`
                : `Screened: terrain coverage complete, ${formatNumber(data.meta.tiles ?? 0, 0, lang)} of ${formatNumber(data.meta.tiles_needed ?? data.meta.tiles ?? 0, 0, lang)} tiles at zoom ${data.meta.terrain_zoom ?? 9}.`}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <SourceChip source="OpenStreetMap" period="ODbL" kind="reported" href="https://www.openstreetmap.org/copyright" />
            <SourceChip source="AWS Terrain" period="terrarium" kind="reported" href="https://registry.opendata.aws/terrain-tiles/" />
            <SourceChip source="NASA POWER" period="2001–2025" kind="reanalysis" href="https://power.larc.nasa.gov/" />
          </div>
        </div>

        {layers ? (
          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            {([
              ['grid', ar ? 'الشبكة' : 'Grid'],
              ['roads', ar ? 'الطرق' : 'Roads'],
              ['cities', ar ? 'المدن' : 'Cities'],
            ] as ['grid' | 'roads' | 'cities', string][]).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setShow((s) => ({ ...s, [k]: !s[k] }))}
                className={`rounded-lg px-2.5 py-1 text-[11px] ${show[k] ? 'bg-leaf-400/20 text-leaf-200' : 'border border-white/12 text-white/50'}`}
              >
                {label}
              </button>
            ))}
            <span className="ms-1 flex items-center gap-1.5 text-[10px] text-white/45">
              <span className="h-0.5 w-4" style={{ background: '#fbbf24' }} /> 300+
              <span className="h-0.5 w-4" style={{ background: '#2dd4bf' }} /> 100–300
              <span className="h-0.5 w-4" style={{ background: '#94a3b8' }} /> &lt;100 kV
            </span>
          </div>
        ) : null}

        {data.outline.path ? (
          <div className="mt-4 overflow-hidden rounded-xl border border-white/8 bg-[#04140f]">
<InView><MapBoundary note={<p className="muted px-3 py-6 text-xs">{ar ? 'الخريطة لا تُرسم على هذا الجهاز (WebGL غير متاح). الأرقام في القائمة بالأسفل كاملة.' : 'The map cannot be drawn on this device (WebGL is unavailable). The numbers in the list below are complete.'}</p>}><Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-white/5" />}>            <CountryMap
              iso3={iso3}
              bbox={data.bbox}
              blocks={data.blocks}
              listed={top.map((x) => x.b)}
              active={activeBlock}
              layers={layers}
              show={show}
              ar={ar}
              onPick={(b: Block) => setActiveBlock(b)}
              onHydro={setHasHydro}
              onView={setView}
            /></Suspense></MapBoundary></InView>
            <MapLegend scope="country" hydro={hasHydro} />
            {data ? (
              <p className="mt-2 px-3 text-[11px] leading-relaxed text-white/55">
                {viewCount == null
                  ? null
                  : ar
                    ? viewCount < 10
                      ? `${formatNumber(viewCount, 0, lang)} قطعة مرشحة في هذا الجزء من الخريطة. تُطرح الأرض الزراعية والعمران والماء والمحميات والمنحدرات فوق ٥٪ قبل رسم أي نقطة، ولهذا يُظهر جزء زراعي نقاطًا قليلة: هي مستبعدة بحكم القاعدة لا ناقصة من الرسم.`
                      : `${formatNumber(viewCount, 0, lang)} قطعة مرشحة في هذا الجزء من الخريطة.`
                    : viewCount < 10
                      ? `${formatNumber(viewCount, 0, lang)} candidate ${viewCount === 1 ? 'parcel' : 'parcels'} in this view. Farmland, built-up land, water, protected areas and slopes over 5% are removed before any dot is drawn, so a farming region shows few: they are excluded by the rule, not missing from the drawing.`
                      : `${formatNumber(viewCount, 0, lang)} candidate parcels in this view.`}
                {iso3 !== 'EGY' ? (
                  <span className="mt-1 block text-white/40">
                    {ar
                      ? 'تحليل الأنهار متاح لمصر فقط حتى الآن؛ لا طبقة أنهار لهذه الدولة على هذه الخريطة.'
                      : 'River analysis is available for Egypt only so far; this country has no river layer on this map.'}
                  </span>
                ) : null}
              </p>
            ) : null}
            <p className="border-t border-white/8 px-3 py-1.5 text-[10px] text-white/45">
              {ar
                ? `كل نقطة موقع مرشح؛ المعروض أفضل ${formatNumber(data.blocks.length, 0, lang)} من ${formatNumber(data.block_total, 0, lang)}، والحلقة الأفتح للعشرة في القائمة.${layers ? ' والخطوط هي الشبكة والطرق التي بُني عليها الترتيب.' : ''}`
                : `Each dot is a candidate site; ${formatNumber(data.blocks.length, 0, lang)} of ${formatNumber(data.block_total, 0, lang)} are drawn, the brighter ones are the ten listed below.${layers ? ' The lines are the grid and roads the ranking is built from.' : ''}`}
              {layers ? (
                <span className="block pt-0.5 text-white/35">
                  OpenStreetMap · ODbL · {layers.meta.extract_date && layers.meta.extract_date !== 'unknown' ? layers.meta.extract_date.slice(0, 10) : layers.meta.generated_at.slice(0, 10)}
                </span>
              ) : null}
            </p>
          </div>
        ) : null}

        <ol className="mt-4 grid gap-1.5 sm:grid-cols-2">
          {top.map(({ b, rank }, i) => {
            const capacity = Math.round(b.area_km2 * MW_PER_KM2)
            const pick = techOf(b)
            const out = outcomeOf(b)
            const opts = optionsOf(b)
            const open = activeBlock === b
            const place = open ? placeOf(b) : null
            return (
              <li
                key={i}
                onClick={() => setActiveBlock(open ? null : b)}
                className={`cursor-pointer rounded-xl border px-3 py-2 text-xs ${open ? 'border-leaf-400/60 bg-leaf-400/5' : 'border-white/8 hover:border-white/20'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="num text-white/50">{i + 1} · {b.lat.toFixed(2)}, {b.lon.toFixed(2)}</span>
                  <span className="num text-leaf-300"><bdi dir="ltr">{formatNumber(b.area_km2, 0, 'en')} km²</bdi></span>
                </div>
                <div className="muted mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px]">
                  <bdi dir="ltr">{kmLabel(b.grid_km)}{b.grid_kv ? ` · ${b.grid_kv} kV` : ''}</bdi>
                  <span className="text-leaf-300">
                    {ar ? 'الملاءمة' : 'score'} {rank}{' '}
                    <span className="text-white/40">{rankBy === 'solar' ? (ar ? '(شمس)' : '(solar)') : (ar ? '(رياح)' : '(wind)')}</span>
                  </span>
                  <span className="text-white/35">{open ? (ar ? 'إغلاق' : 'close') : (ar ? 'التفاصيل' : 'details')}</span>
                </div>
                {open ? (
                  <div className="mt-2 border-t border-white/10 pt-2">
                    {place ? (
                      <p className="text-[11px] font-semibold text-white/80">{ar ? `قرب ${place.name}` : `Near ${place.name}`}</p>
                    ) : null}
                    {opts ? (
                      <div className="mt-1 space-y-1">
                        {parcelReason(b, {
                          lang: lang,
                          tech: opts.cheaper.tech,
                          lcoeSolar: opts.solar.lcoeUsdPerMwh,
                          lcoeWind: opts.wind.lcoeUsdPerMwh,
                          screens: data.meta.constraints ?? [],
                        }).map((line, k) => (
                          <p key={k} className="text-[11px] leading-relaxed text-white/70">{line}</p>
                        ))}
                      </div>
                    ) : null}
                    <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px]">
                      <div><dt className="text-white/45">{ar ? 'أقرب خط كهرباء' : 'nearest power line'}</dt><dd className="num"><bdi dir="ltr">{kmLabel(b.grid_km)}{b.grid_kv ? ` · ${b.grid_kv} kV` : b.grid_class === 'unknown' ? ' · voltage not recorded' : ''}</bdi></dd></div>
                      <div><dt className="text-white/45">{ar ? 'أقرب طريق' : 'nearest road'}</dt><dd className="num"><bdi dir="ltr">{b.road_km === null ? t('unavailable') : `${formatNumber(b.road_km, 1, 'en')} km`}</bdi></dd></div>
                      <div><dt className="text-white/45">{ar ? 'أقرب مدينة' : 'nearest city'}</dt><dd className="num"><bdi dir="ltr">{b.city_km === null ? t('unavailable') : `${formatNumber(b.city_km, 1, 'en')} km`}</bdi></dd></div>
                      <div><dt className="text-white/45">{ar ? 'الإشعاع اليومي' : 'daily irradiance'}</dt><dd className="num"><bdi dir="ltr">{b.ghi_daily === null ? t('unavailable') : `${formatNumber(b.ghi_daily, 2, 'en')} kWh/m²/day`}</bdi></dd></div>
                      <div><dt className="text-white/45">{ar ? 'سرعة الريح عند ٥٠ م' : 'wind speed at 50 m'}</dt><dd className="num"><bdi dir="ltr">{typeof b.wind_ms === 'number' ? `${formatNumber(b.wind_ms, 2, 'en')} m/s` : t('unavailable')}</bdi></dd></div>
                      {pick && out ? (
                        <>
                          <div><dt className="text-white/45">{ar ? 'التقنية الأنسب هنا' : 'cheaper technology here'}</dt><dd className="font-semibold">{pick.tech === 'solar' ? (ar ? 'شمسية' : 'solar') : (ar ? 'ريحية' : 'wind')}</dd></div>
                          <div><dt className="text-white/45">{ar ? 'قدرة المحطة' : 'plant capacity'}</dt><dd className="num"><bdi dir="ltr">{formatNumber(capacity, 0, 'en')} MW</bdi></dd></div>
                          <div><dt className="text-white/45">{ar ? 'تكلفة الإنشاء' : 'build cost'}</dt><dd className="num"><bdi dir="ltr">{formatNumber(out.capexUsdM, 1, 'en')} million USD</bdi></dd></div>
                          <div><dt className="text-white/45">{ar ? 'تكلفة الكهرباء على مدى العمر' : 'lifetime cost of power'}</dt><dd className="num"><bdi dir="ltr">{formatNumber(out.lcoeUsdPerMwh, 1, 'en')} USD/MWh</bdi></dd></div>
                          <div><dt className="text-white/45">{ar ? 'الطاقة السنوية' : 'annual energy'}</dt><dd className="num"><bdi dir="ltr">{formatNumber(out.annualGwh, 0, 'en')} GWh/yr</bdi></dd></div>
                          <div><dt className="text-white/45">{ar ? 'وقود مُستبدَل سنويًا' : 'fuel displaced a year'}</dt><dd className="num"><bdi dir="ltr">{formatNumber(out.barrelsYear / 1000, 0, 'en')}k barrels/yr</bdi></dd></div>
                          <div><dt className="text-white/45">{ar ? 'انبعاثات متجنَّبة سنويًا' : 'avoided emissions a year'}</dt><dd className="num text-leaf-300"><bdi dir="ltr">{out.avoidedTYear === null ? t('unavailable') : `${formatNumber(out.avoidedTYear, 0, 'en')} t/yr`}</bdi></dd></div>
                          {(() => {
                            const v = displacedValue({
                              annualGwh: out.annualGwh,
                              capexUsdM: out.capexUsdM,
                              capacityMw: capacity,
                              opexUsdPerKwYear: out.inputs.opexUsdPerKwYear,
                              fossilSharePct,
                              benchmarkUsdPerMwh: FOSSIL_BENCHMARK.usdPerMwh,
                              lifetimeYears: out.inputs.lifetimeYears,
                            })
                            return (
                              <>
                                <div><dt className="text-white/45">{ar ? 'قيمة الكهرباء المُزاحة' : 'value of electricity displaced'}</dt><dd className="num text-leaf-300"><bdi dir="ltr">{v === null ? t('unavailable') : `${formatNumber(v.netAnnualUsd / 1e6, 2, 'en')} M$/yr`}</bdi></dd></div>
                                <div><dt className="text-white/45">{ar ? 'استرداد التكلفة' : 'simple payback'}</dt><dd className="num"><bdi dir="ltr">{v === null || v.paybackYears === null ? t('unavailable') : `${formatNumber(v.paybackYears, 1, 'en')} yr`}</bdi></dd></div>
                              </>
                            )
                          })()}
                        </>
                      ) : null}
                    </dl>
                      {out ? <p className="mt-1.5 text-[10px] leading-relaxed text-white/40">
                        {ar ? 'الأساس: ' : 'Basis: '}
                        <bdi dir="ltr">{formatNumber(out.inputs.capexUsdPerKw, 0, 'en')}</bdi> USD/kW {ar ? 'إنشاء' : 'installed'} · <bdi dir="ltr">{formatNumber(out.inputs.opexUsdPerKwYear, 1, 'en')}</bdi> USD/kW/yr {ar ? 'تشغيل' : 'O&M'} · <bdi dir="ltr">{out.inputs.lifetimeYears}</bdi> {ar ? 'سنة' : 'yr'} · <bdi dir="ltr">{formatNumber(out.inputs.waccReal * 100, 1, 'en')}%</bdi> {ar ? 'خصم حقيقي' : 'real discount'} <span className="text-white/30">{ar ? "الإنشاء: IRENA 2025 Fig. S1 · التشغيل: IRENA 2023 Annex I · العمر والخصم: IRENA 2025 Table A1" : "installed: IRENA 2025 Fig. S1 · O&M: IRENA 2023 Annex I · life and rate: IRENA 2025 Table A1"}</span> · {ar ? 'معامل سعة من إشعاع هذه القطعة × ٠٫٨٠' : "capacity factor from this parcel's irradiance x 0.80"} <span className="rounded bg-amber-400/10 px-1 text-amber-200/70">{ar ? 'اختيارنا' : 'our choice'}</span> · {ar ? 'بدون تدهور أو دعم' : 'no degradation, no subsidy'} <span className="rounded bg-amber-400/10 px-1 text-amber-200/70">{ar ? 'اختيارنا' : 'our choice'}</span>
                      </p> : null}
                  </div>
                ) : null}
              </li>
            )
          })}
        </ol>

        <Legend />

        <div className="mt-4 rounded-xl border border-amber-300/20 bg-amber-300/5 p-3">
          <h3 className="text-xs font-semibold text-amber-200/80">{ar ? 'ما لا تشمله هذه القائمة' : 'What this list does not include'}</h3>
          <ul className="muted mt-1.5 space-y-1 text-[11px] leading-relaxed">
            <li>
              {ar
                ? 'الإشعاع ما زال من خلايا NASA POWER بدرجة واحدة (~١١١ كم)، فكل المواقع داخل الخلية الواحدة لها نفس الإشعاع؛ الفرق بينها يأتي من الوصول لا من الشمس.'
                : 'Irradiance is still NASA POWER at one degree (~111 km), so sites inside the same cell share it; what separates them here is access, not sunshine.'}
            </li>
            <li>
              {ar
                ? 'لا تشمل: ملكية الأرض، ولا التصاريح، ولا سعة التوصيل ولا تكلفته.'
                : 'Not included: land ownership, permits, or the capacity and cost of a connection.'}
            </li>
            <li>
              {ar
                ? 'المحميات من OpenStreetMap وهي ناقصة؛ القاعدة الرسمية (WDPA) تحتاج تسجيلًا لم أستطع إتمامه هنا.'
                : 'Protected areas come from OpenStreetMap and are incomplete; the authoritative WDPA register needs a registration I could not complete here.'}
            </li>
            <li>
              {ar
                ? 'الترتيب يستخدم المسافة إلى أقرب خط مرسوم وأقرب طريق، لكنه لا يعني أن الخط يستطيع استقبال هذه القدرة: سعة الشبكة غير معروفة، ولا قرب المستهلكين. هذه شروط حقيقية لأي قرار بناء.'
                : 'The ranking uses the distance to the nearest mapped line and road. That is not evidence the line can carry this plant: grid capacity is unknown, and distance to demand is not counted. Those decide real projects.'}
            </li>
          </ul>
        </div>
      </div>
    </section>
  )
}
