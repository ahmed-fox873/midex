import { useEffect, useState } from 'react'
import { useI18n } from '../i18n'
import { asset, formatNumber } from '../lib/data'
import { plantOutcome, solarCf, type Tech } from '../lib/plant'
import { capacityFactor } from '../lib/wind'
import { SourceChip } from './Provenance'
import { parcelReason } from '../lib/parcel'

type Block = { lon: number; lat: number; area_km2: number; ghi_daily: number | null; wind_ms?: number | null; grid_km: number | null; grid_kv: number | null; grid_class: string | null; road_km: number | null; city_km: number | null; penalty: number | null; score: number | null }
type Sites = {
  meta: { country: string; grid_km: number; generated_at: string; constraints: string[] }
  coverage: { land_cells: number; suitable_cells: number; share: number | null }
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
  cities: [number, number, string, string][]
}

/** Voltage classes, so a 400 kV line and a 66 kV line cannot look alike. */
const VOLT_COLOR = (v: number | null) => (v === null ? '#7c8a85' : v >= 300 ? '#fbbf24' : v >= 100 ? '#2dd4bf' : '#94a3b8')

export function SiteFinder({ iso3, gridIntensity }: { iso3: string; gridIntensity: number | null }) {
  const { t, lang } = useI18n()
  const ar = lang === 'ar'
  const [data, setData] = useState<Sites | null>(null)
  const [missing, setMissing] = useState(false)
  const [activeBlock, setActiveBlock] = useState<Block | null>(null)
  const [layers, setLayers] = useState<Layers | null>(null)
  const [show, setShow] = useState({ grid: true, roads: false, cities: true })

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
    fetch(asset(`data/sites/${iso3}.json`), { cache: 'no-cache' })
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

  // one site per half-degree bin, so the list shows different parts of the country rather than
  // ten neighbouring blocks that share the same one-degree irradiance value
  const seen = new Set<string>()
  const top = data.blocks.filter((b) => {
    const key = `${Math.round(b.lat * 2)}:${Math.round(b.lon * 2)}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  }).slice(0, 10)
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
  const techOf = (b: Block) => {
    const o = optionsOf(b)
    return o ? { tech: o.cheaper.tech, cf: o.cheaper.cf } : null
  }
  const outcomeOf = (b: Block) => optionsOf(b)?.cheaper.out ?? null
  const project = (lon: number, lat: number) => ({
    x: ((lon + 180) / 360) * data.outline.width,
    y: ((90 - lat) / 180) * data.outline.height,
  })
  const vb = {
    x: ((data.bbox[0] + 180) / 360) * data.outline.width - 8,
    y: ((90 - data.bbox[3]) / 180) * data.outline.height - 8,
    w: ((data.bbox[2] - data.bbox[0]) / 360) * data.outline.width + 16,
    h: ((data.bbox[3] - data.bbox[1]) / 180) * data.outline.height + 16,
  }
  const vbWidth = Math.max(vb.w, vb.h)

  return (
    <section className="mt-8">
      <div className="card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{ar ? 'أراضي مرشحة للبناء' : 'Candidate land'}</h2>
            <p className="muted mt-1 max-w-2xl text-xs leading-relaxed">
              {ar
                ? `شبكة بخلية ${data.meta.grid_km} كم، بعد استبعاد الماء والعمران والزراعة والمحميات والمنحدرات فوق ٥٪. ${formatNumber(data.coverage.share ?? 0, 1, lang)}% من الأراضي داخل مواقع مرشحة، و${formatNumber(data.block_total, 0, lang)} موقعًا بحجم ${formatNumber(top[0]?.area_km2 ?? 0, 0, lang)} كم². الترتيب = ٦٠٪ قوة الشمس + ٤٠٪ سهولة الوصول (شبكة، طريق، مدينة).`
                : `A ${data.meta.grid_km} km grid after excluding water, built-up land, farmland, protected areas and slopes over 5%. ${formatNumber(data.coverage.share ?? 0, 1, lang)}% of the land lies inside candidate sites, across ${formatNumber(data.block_total, 0, lang)} of them at ${formatNumber(top[0]?.area_km2 ?? 0, 0, lang)} km². Ranking = 60% sunshine + 40% access (grid, road, city).`}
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
            <svg
              viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
              className="w-full"
              role="img"
              aria-label={ar ? 'خريطة المواقع المرشحة' : 'Map of candidate sites'}
            >
              <path d={data.outline.path} fill="#12301f" stroke="rgba(255,255,255,.18)" strokeWidth="0.6" />
              {layers && show.roads
                ? layers.roads.map((r, i) => (
                    <polyline
                      key={`r${i}`}
                      points={r.p.map(([lon, lat]) => { const q = project(lon, lat); return `${q.x},${q.y}` }).join(' ')}
                      fill="none"
                      stroke="#8fa39b"
                      strokeWidth={0.3}
                      opacity={0.45}
                    />
                  ))
                : null}
              {layers && show.grid
                ? layers.lines.map((l, i) => (
                    <polyline
                      key={`l${i}`}
                      points={l.p.map(([lon, lat]) => { const q = project(lon, lat); return `${q.x},${q.y}` }).join(' ')}
                      fill="none"
                      stroke={VOLT_COLOR(l.v)}
                      strokeWidth={0.45}
                      opacity={0.85}
                    />
                  ))
                : null}
              {layers && show.grid
                ? layers.substations.map(([lon, lat, v], i) => {
                    const q = project(lon, lat)
                    return <rect key={`s${i}`} x={q.x - 0.45} y={q.y - 0.45} width={0.9} height={0.9} fill={VOLT_COLOR(v)} opacity={0.9} />
                  })
                : null}
              {layers && show.cities
                ? layers.cities.map(([lon, lat, name], i) => {
                    const q = project(lon, lat)
                    return (
                      <circle key={`c${i}`} cx={q.x} cy={q.y} r={0.5} fill="#f4f7f5" opacity={0.65}>
                        <title>{name || ''}</title>
                      </circle>
                    )
                  })
                : null}
              {data.blocks.map((b, i) => {
                const p = project(b.lon, b.lat)
                const on = activeBlock === b
                const listed = top.includes(b)
                return (
                  <g key={i} onClick={() => setActiveBlock(on ? null : b)} className="cursor-pointer">
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={on ? 2.2 : listed ? 1.3 : data.blocks.length > 200 ? 0.75 : 1.0}
                      fill={on ? '#f4f7f5' : '#34d399'}
                      opacity={on ? 1 : listed ? 0.9 : 0.45}
                      stroke={listed && !on ? '#04140f' : 'none'}
                      strokeWidth={0.4}
                    />
                    <circle cx={p.x} cy={p.y} r={vbWidth / 70} fill="transparent" />
                    <title>{`${b.lat.toFixed(2)}, ${b.lon.toFixed(2)} · ${b.score ?? ''}`}</title>
                  </g>
                )
              })}
            </svg>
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

        {activeBlock ? (() => {
          const b = activeBlock
          const opts = optionsOf(b)
          const pick = opts ? { tech: opts.cheaper.tech, cf: opts.cheaper.cf } : null
          const out = opts ? opts.cheaper.out : null
          return (
            <div className="mt-4 rounded-xl border border-leaf-400/30 bg-leaf-400/5 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="num text-xs text-white/60" dir="ltr">{b.lat.toFixed(2)}, {b.lon.toFixed(2)}</span>
                <button onClick={() => setActiveBlock(null)} className="btn-ghost text-[11px]">{ar ? 'إغلاق' : 'Close'}</button>
              </div>
              <div className="mt-2 space-y-1">
                {parcelReason(b, {
                  lang: lang,
                  tech: opts ? opts.cheaper.tech : null,
                  lcoeSolar: opts ? opts.solar.lcoeUsdPerMwh : null,
                  lcoeWind: opts ? opts.wind.lcoeUsdPerMwh : null,
                  screens: data.meta.constraints ?? [],
                }).map((line, k) => (
                  <p key={k} className="text-[11px] leading-relaxed text-white/75">{line}</p>
                ))}
              </div>
              <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px] sm:grid-cols-3">
                <div><dt className="text-white/45">{ar ? 'الملاءمة' : 'score'}</dt><dd className="num font-semibold">{b.score ?? t('unavailable')}</dd></div>
                <div><dt className="text-white/45">{ar ? 'المساحة' : 'area'}</dt><dd className="num">{formatNumber(b.area_km2, 0, lang)} km²</dd></div>
                <div><dt className="text-white/45">{ar ? 'الإشعاع' : 'irradiance'}</dt><dd className="num">{b.ghi_daily === null ? t('unavailable') : `${formatNumber(b.ghi_daily, 2, lang)} kWh/m²/d`}</dd></div>
                <div><dt className="text-white/45">{ar ? 'الريح ٥٠ م' : 'wind 50 m'}</dt><dd className="num">{typeof b.wind_ms === 'number' ? `${formatNumber(b.wind_ms, 2, lang)} m/s` : t('unavailable')}</dd></div>
                <div><dt className="text-white/45">{ar ? 'أقرب خط' : 'nearest line'}</dt><dd className="num">{b.grid_kv ? `${b.grid_kv} kV` : b.grid_class === 'unknown' ? (ar ? 'غير معروف' : 'unknown') : '—'} · {b.grid_km ?? '—'} km</dd></div>
                <div><dt className="text-white/45">{ar ? 'الطريق' : 'road'}</dt><dd className="num">{b.road_km ?? '—'} km</dd></div>
                <div><dt className="text-white/45">{ar ? 'أقرب مدينة' : 'nearest city'}</dt><dd className="num">{b.city_km === null ? t('unavailable') : `${formatNumber(b.city_km, 1, lang)} km`}</dd></div>
                {pick && out ? (
                  <>
                    <div><dt className="text-white/45">{ar ? 'أنسب تقنية' : 'best technology'}</dt><dd className="font-semibold">{pick.tech === 'solar' ? t('score_solar') : t('score_wind')}</dd></div>
                    <div><dt className="text-white/45">{ar ? 'التكلفة' : 'cost'}</dt><dd className="num font-semibold">{formatNumber(out.capexUsdM, 1, lang)} M$</dd></div>
                    <div><dt className="text-white/45">LCOE</dt><dd className="num">{formatNumber(out.lcoeUsdPerMwh, 1, lang)} $/MWh</dd></div>
                    <div><dt className="text-white/45">{ar ? 'الطاقة' : 'energy'}</dt><dd className="num">{formatNumber(out.annualGwh, 0, lang)} GWh</dd></div>
                    <div><dt className="text-white/45">{ar ? 'وقود مُستبدَل' : 'fuel'}</dt><dd className="num">{formatNumber(out.barrelsYear / 1000, 1, lang)}k bbl</dd></div>
                    <div><dt className="text-white/45">{ar ? 'انبعاثات متجنَّبة' : 'avoided CO₂'}</dt><dd className="num text-leaf-300">{out.avoidedTYear === null ? t('unavailable') : `${formatNumber(out.avoidedTYear, 0, lang)} t`}</dd></div>
                  </>
                ) : null}
              </dl>
              {!pick ? <p className="muted mt-2 text-[11px]">{t('unavailable')}</p> : null}
            </div>
          )
        })() : null}

        <ol className="mt-4 grid gap-1.5 sm:grid-cols-2">
          {top.map((b, i) => {
            const capacity = Math.round(b.area_km2 * MW_PER_KM2)
            const pick = techOf(b)
            const out = outcomeOf(b)
            return (
              <li
                key={i}
                onClick={() => setActiveBlock(activeBlock === b ? null : b)}
                className={`cursor-pointer rounded-xl border px-3 py-2 text-xs ${activeBlock === b ? 'border-leaf-400/60 bg-leaf-400/5' : 'border-white/8 hover:border-white/20'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="num text-white/50">{i + 1} · {b.lat.toFixed(2)}, {b.lon.toFixed(2)}</span>
                  <span className="num text-leaf-300">{formatNumber(b.area_km2, 0, lang)} km²</span>
                </div>
                <div className="muted mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px]">
                  <span>
                    {ar ? 'أقرب خط' : 'line'}{' '}
                    {b.grid_kv ? `${b.grid_kv} kV` : b.grid_class === 'unknown' ? (ar ? 'غير معروف' : 'unknown') : '—'} · {b.grid_km ?? '—'} km
                  </span>
                  <span>{ar ? 'الطريق' : 'road'} {b.road_km ?? '—'} km</span>
                  <span>{ar ? 'مدينة' : 'city'} {b.city_km ?? '—'} km</span>
                  <span className="text-leaf-300">{ar ? 'درجة' : 'score'} {b.score ?? '—'}</span>
                </div>
                {pick ? (
                  <div className="muted mt-1 flex flex-wrap items-center gap-x-3 text-[11px]">
                    <span className="text-white/70">{pick.tech === 'solar' ? t('score_solar') : t('score_wind')}</span>
                  </div>
                ) : null}
                {out ? (
                  <div className="muted mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px]">
                    <span>{capacity} MW · {formatNumber(out.capexUsdM, 0, lang)} M$</span>
                    <span>{formatNumber(out.annualGwh, 0, lang)} GWh/yr</span>
                    <span>{formatNumber(out.barrelsYear / 1000, 0, lang)}k bbl/yr</span>
                    <span>{out.avoidedTYear === null ? t('unavailable') : `${formatNumber(out.avoidedTYear, 0, lang)} tCO₂/yr`}</span>
                  </div>
                ) : null}
              </li>
            )
          })}
        </ol>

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
                ? 'لا تشمل: ملكية الأرض، ولا التصاريح، ولا تكلفة التوصيل الفعلية.'
                : 'Not included: land ownership, permits, or the real cost of a connection.'}
            </li>
            <li>
              {ar
                ? 'المحميات من OpenStreetMap وهي ناقصة؛ القاعدة الرسمية (WDPA) تحتاج تسجيلًا لم أستطع إتمامه هنا.'
                : 'Protected areas come from OpenStreetMap and are incomplete; the authoritative WDPA register needs a registration I could not complete here.'}
            </li>
            <li>
              {ar
                ? 'لا تشمل: الشبكة الكهربائية، الطرق، ملكية الأرض، التصاريح، ولا قرب المستهلكين. هذه شروط حقيقية لأي قرار بناء.'
                : 'Not included: the electricity grid, roads, land ownership, permits, or distance to demand. Those decide real projects.'}
            </li>
          </ul>
        </div>
      </div>
    </section>
  )
}
