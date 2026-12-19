import { useEffect, useState } from 'react'
import { useI18n } from '../i18n'
import { asset, formatNumber } from '../lib/data'
import { plantOutcome } from '../lib/plant'
import { SourceChip } from './Provenance'

type Block = { lon: number; lat: number; area_km2: number; ghi_daily: number | null; grid_km: number | null; road_km: number | null; city_km: number | null; penalty: number | null; score: number | null }
type Sites = {
  meta: { country: string; grid_km: number; generated_at: string; constraints: string[] }
  coverage: { land_cells: number; suitable_cells: number; share: number | null }
  outline: { path: string | null; width: number; height: number }
  bbox: [number, number, number, number]
  blocks: Block[]
  block_total: number
}

const MW_PER_KM2 = 10

export function SiteFinder({ iso3, gridIntensity }: { iso3: string; gridIntensity: number | null }) {
  const { t, lang } = useI18n()
  const ar = lang === 'ar'
  const [data, setData] = useState<Sites | null>(null)
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    let alive = true
    fetch(asset(`data/sites/${iso3}.json`), { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: Sites) => { if (alive) setData(d) })
      .catch(() => { if (alive) setMissing(true) })
    return () => { alive = false }
  }, [iso3])

  if (missing || !data) return null

  // one site per half-degree bin, so the list shows different parts of the country rather than
  // ten neighbouring blocks that share the same one-degree irradiance value
  const seen = new Set<string>()
  const top = data.blocks.filter((b) => {
    const key = `${Math.round(b.lat * 2)}:${Math.round(b.lon * 2)}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  }).slice(0, 10)
  const project = (lon: number, lat: number) => ({
    x: ((lon + 180) / 360) * data.outline.width,
    y: ((90 - lat) / 180) * data.outline.height,
  })

  return (
    <section className="mt-8">
      <div className="card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{ar ? 'أراضي مرشحة للبناء' : 'Candidate land'}</h2>
            <p className="muted mt-1 max-w-2xl text-xs leading-relaxed">
              {ar
                ? `شبكة بخلية ${data.meta.grid_km} كم، بعد استبعاد الماء والعمران والزراعة والمحميات والمنحدرات فوق ٥٪. ${formatNumber(data.coverage.share ?? 0, 1, lang)}% من الأراضي تمرّ، و${formatNumber(data.block_total, 0, lang)} موقعًا بحجم ${formatNumber(top[0]?.area_km2 ?? 0, 0, lang)} كم². الترتيب = ٦٠٪ قوة الشمس + ٤٠٪ سهولة الوصول (شبكة، طريق، مدينة).`
                : `A ${data.meta.grid_km} km grid after excluding water, built-up land, farmland, protected areas and slopes over 5%. ${formatNumber(data.coverage.share ?? 0, 1, lang)}% of the land passes, across ${formatNumber(data.block_total, 0, lang)} candidate sites of ${formatNumber(top[0]?.area_km2 ?? 0, 0, lang)} km². Ranking = 60% sunshine + 40% access (grid, road, city).`}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <SourceChip source="OpenStreetMap" period="ODbL" kind="reported" href="https://www.openstreetmap.org/copyright" />
            <SourceChip source="AWS Terrain" period="terrarium" kind="reported" href="https://registry.opendata.aws/terrain-tiles/" />
            <SourceChip source="NASA POWER" period="2001–2025" kind="reanalysis" href="https://power.larc.nasa.gov/" />
          </div>
        </div>

        {data.outline.path ? (
          <div className="mt-4 overflow-hidden rounded-xl border border-white/8 bg-[#04140f]">
            <svg
              viewBox={`${((data.bbox[0] + 180) / 360) * data.outline.width - 8} ${((90 - data.bbox[3]) / 180) * data.outline.height - 8} ${((data.bbox[2] - data.bbox[0]) / 360) * data.outline.width + 16} ${((data.bbox[3] - data.bbox[1]) / 180) * data.outline.height + 16}`}
              className="w-full"
              role="img"
              aria-label={ar ? 'خريطة المواقع المرشحة' : 'Map of candidate sites'}
            >
              <path d={data.outline.path} fill="#12301f" stroke="rgba(255,255,255,.18)" strokeWidth="0.6" />
              {top.map((b, i) => {
                const p = project(b.lon, b.lat)
                return <circle key={i} cx={p.x} cy={p.y} r={1.1} fill="#34d399" opacity={0.75} />
              })}
            </svg>
          </div>
        ) : null}

        <ol className="mt-4 grid gap-1.5 sm:grid-cols-2">
          {top.map((b, i) => {
            const annualInsolation = (b.ghi_daily ?? 0) * 365.25
            const cf = annualInsolation > 0 ? (annualInsolation * 0.8) / 8760 : null
            const capacity = Math.round(b.area_km2 * MW_PER_KM2)
            const out = plantOutcome({ tech: 'solar', capacityMw: capacity, capacityFactor: cf, iso3, gridIntensity })
            return (
              <li key={i} className="rounded-xl border border-white/8 px-3 py-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="num text-white/50">{i + 1} · {b.lat.toFixed(2)}, {b.lon.toFixed(2)}</span>
                  <span className="num text-leaf-300">{formatNumber(b.area_km2, 0, lang)} km²</span>
                </div>
                <div className="muted mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px]">
                  <span>{ar ? 'الشبكة' : 'grid'} {b.grid_km ?? '—'} km</span>
                  <span>{ar ? 'الطريق' : 'road'} {b.road_km ?? '—'} km</span>
                  <span>{ar ? 'مدينة' : 'city'} {b.city_km ?? '—'} km</span>
                  <span className="text-leaf-300">{ar ? 'درجة' : 'score'} {b.score ?? '—'}</span>
                </div>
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
                ? 'المسافات من OpenStreetMap: خطوط الكهرباء والمحطات والطرق والمدن. لا تعرف سعة المحطة ولا جهد الخط، ولا ملكية الأرض ولا التصاريح، ولا تكلفة توصيل فعلية.'
                : 'Distances come from OpenStreetMap: power lines, substations, roads and cities. They do not know a substation\u2019s spare capacity or a line\u2019s voltage, and there is no land ownership, permits or real connection cost here.'}
            </li>
            <li>
              {ar
                ? 'المحميات من OpenStreetMap وهي ناقصة لمصر؛ القاعدة الرسمية (WDPA) تحتاج تسجيلًا لم أستطع إتمامه هنا.'
                : 'Protected areas come from OpenStreetMap and are incomplete for Egypt; the authoritative WDPA register needs a registration I could not complete here.'}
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
