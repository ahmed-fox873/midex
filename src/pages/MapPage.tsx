import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'
import { asset, formatNumber } from '../lib/data'
import { SourceChip } from '../components/Provenance'
import { Skeleton } from '../components/Skeleton'
import { plantOutcome, solarCf, solarScoreFromGhi, type Tech } from '../lib/plant'
import { capacityFactor } from '../lib/wind'

type Shape = {
  iso: string; name_en: string; name_ar: string | null; d: string
  solar: number | null; wind: number | null; solar_cells: number; wind_cells: number
  solar_insolation: number | null
  solar_cf: number | null; wind_cf: number | null; hydro_share: number | null
  best: Tech | null; best_score: number | null
  carbon_intensity: number | null; carbon_year: number | null
  rankable: boolean; sovereign: string
}
type WorldFile = { width: number; height: number; meta: { source: string; scores: { method_version: string; grid_date: string; generated_at?: string } }; shapes: Shape[] }
type PointCell = [number, number, number, number]
type PointData = { meta: { source: string; generated_at: string }; solar: PointCell[]; wind: PointCell[] }

type Parcel = {
  lon: number; lat: number; area_km2: number; ghi_daily: number
  grid_km: number; grid_class: string; grid_kv: number | null
  road_km: number; city_km: number | null; score: number; wind_ms?: number
}
type SiteFile = { meta: { country: string; grid_km: number; generated_at?: string }; bbox?: number[]; blocks: Parcel[]; block_total: number }
type View = { x: number; y: number; w: number; h: number }

/** Country parcel files are static per build; a country without one has no land screening yet. */
const siteCache = new Map<string, SiteFile | null>()
async function loadSite(iso: string): Promise<SiteFile | null> {
  if (siteCache.has(iso)) return siteCache.get(iso) ?? null
  const res = await fetch(asset(`data/sites/${iso}.json`), { cache: 'no-cache' })
  const data = res.ok ? ((await res.json()) as SiteFile) : null
  siteCache.set(iso, data)
  return data
}

/** Bounds of a country path in world pixels; paths are absolute M/L/Z pairs. */
function boundsOf(d: string): View {
  const nums = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number)
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (let i = 0; i + 1 < nums.length; i += 2) {
    const x = nums[i], y = nums[i + 1]
    if (x < x0) x0 = x
    if (x > x1) x1 = x
    if (y < y0) y0 = y
    if (y > y1) y1 = y
  }
  const w = Math.max(x1 - x0, 0.6), h = Math.max(y1 - y0, 0.6)
  const padX = w * 0.06, padY = h * 0.06
  return { x: x0 - padX, y: y0 - padY, w: w + padX * 2, h: h + padY * 2 }
}

let pointCache: PointData | null = null
async function loadPoints(): Promise<PointData> {
  if (pointCache) return pointCache
  const res = await fetch(asset('data/points.json'), { cache: 'no-cache' })
  pointCache = (await res.json()) as PointData
  return pointCache
}

type Mode = 'best' | 'suitability' | 'solar' | 'wind' | 'hydro'

/** Suitability runs red at the weakest end to green at the strongest, as the user asked for. */
const SUITABILITY = ['#b91c1c', '#ea580c', '#eab308', '#84cc16', '#16a34a']
const HYDRO = ['#0e2a22', '#155e75', '#0891b2', '#22d3ee']
const TECH_COLOR: Record<Tech, string> = { solar: '#fbbf24', wind: '#2dd4bf', hydro: '#38bdf8' }

function shade(t: number, ramp: string[]): string {
  const x = Math.max(0, Math.min(1, t)) * (ramp.length - 1)
  const i = Math.min(ramp.length - 2, Math.floor(x))
  const f = x - i
  const hex = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
  const a = hex(ramp[i]), b = hex(ramp[i + 1])
  const c = a.map((v, k) => Math.round(v + (b[k] - v) * f))
  return `rgb(${c[0]},${c[1]},${c[2]})`
}

export function MapPage() {
  const { t, lang } = useI18n()
  const ar = lang === 'ar'
  const [world, setWorld] = useState<WorldFile | null>(null)
  const [deepIso] = useState<string | null>(() =>
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('iso') : null,
  )
  const [error, setError] = useState<string | null>(null)
  const [mode, setMode] = useState<Mode>(() => {
    const fromUrl = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('tech') : null
    return fromUrl === 'wind' || fromUrl === 'solar' || fromUrl === 'hydro' ? (fromUrl as Mode) : 'best'
  })
  const [selected, setSelected] = useState<Shape | null>(null)
  const [point, setPoint] = useState<{ lon: number; lat: number; solar: number | null; wind: number | null; n: number } | null>(null)
  const [capacityMw, setCapacityMw] = useState(50)
  const [view, setView] = useState<View | null>(null)
  const [sites, setSites] = useState<SiteFile | null>(null)
  const [parcel, setParcel] = useState<Parcel | null>(null)
  const [cells, setCells] = useState<PointCell[] | null>(null)

  useMemo(() => {
    fetch(asset('data/world.json'), { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: WorldFile) => {
        setWorld(d)
        if (deepIso) {
          const shape = d.shapes.find((s) => s.iso === deepIso.toUpperCase())
          if (shape) pickCountry(shape, d)
        }
      })
      .catch((e: Error) => setError(e.message))
  }, [])

  const valueOf = (s: Shape, m: Mode): number | null => {
    if (m === 'solar') return s.solar
    if (m === 'wind') return s.wind
    if (m === 'hydro') return s.hydro_share
    if (m === 'suitability') return s.solar === null && s.wind === null ? null : Math.max(s.solar ?? -1, s.wind ?? -1)
    return s.best_score
  }

  const fillFor = (s: Shape): string => {
    if (!s.rankable && mode !== 'hydro') return '#1f2a26'
    if (mode === 'best' && !(view && (sites || cells))) {
      if (!s.best) return '#1b2b25'
      return TECH_COLOR[s.best]
    }
    const v = valueOf(s, mode)
    if (v === null) return '#1b2b25'
    return shade(mode === 'hydro' ? v / 100 : v / 100, mode === 'hydro' ? HYDRO : SUITABILITY)
  }

  const ranked = useMemo(() => {
    if (!world) return []
    return world.shapes
      .filter((s) => s.rankable)
      .filter((s) => valueOf(s, mode) !== null)
      .sort((a, b) => Number(valueOf(b, mode) ?? -1) - Number(valueOf(a, mode) ?? -1))
      .slice(0, 12)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world, mode])

  const pickCountry = (s: Shape | null, w: WorldFile | null = world) => {
    setSelected(s)
    setPoint(null)
    setParcel(null)
    setSites(null)
    setCells(null)
    if (!s || !w) { setView(null); return }
    setView(boundsOf(s.d))
    loadSite(s.iso).then((file) => {
      setSites(file)
      if (!file) {
        loadPoints().then((d) => {
          const b = boundsOf(s.d)
          const lon0 = (b.x / w.width) * 360 - 180
          const lon1 = ((b.x + b.w) / w.width) * 360 - 180
          const lat1 = 90 - (b.y / w.height) * 180
          const lat0 = 90 - ((b.y + b.h) / w.height) * 180
          setCells(d.solar.filter((c) => c[0] >= lon0 && c[0] <= lon1 && c[1] >= lat0 && c[1] <= lat1))
        })
      }
    })
  }

  const handleClick = (e: React.MouseEvent<SVGElement>, iso?: string) => {
    if (!world) return
    if (iso) {
      pickCountry(world.shapes.find((s) => s.iso === iso) ?? null)
      return
    }
    const svg = (e.currentTarget as SVGElement).ownerSVGElement ?? (e.currentTarget as SVGSVGElement)
    const rect = svg.getBoundingClientRect()
    const x = ((e.clientX - rect.left) / rect.width) * world.width
    const y = ((e.clientY - rect.top) / rect.height) * world.height
    const lon = (x / world.width) * 360 - 180
    const lat = 90 - (y / world.height) * 180
    loadPoints().then((data) => {
      const find = (cells: PointCell[]) => {
        let best: PointCell | null = null
        let bestD = Infinity
        for (const c of cells) {
          const d = (c[0] - lon) ** 2 + (c[1] - lat) ** 2
          if (d < bestD) { bestD = d; best = c }
        }
        return best
      }
      const s = find(data.solar)
      const w = find(data.wind)
      setPoint({
        lon: Math.round(lon * 10) / 10,
        lat: Math.round(lat * 10) / 10,
        solar: s ? s[2] : null,
        wind: w ? w[2] : null,
        n: s ? s[3] : 0,
      })
      setSelected(null)
    })
  }

  const name = (s: Shape) => (ar && s.name_ar ? s.name_ar : s.name_en)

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

  const parcelTech: Tech | null = parcel
    ? (() => {
        if (typeof parcel.wind_ms !== 'number') return null
        const cfSolar = solarCf(parcel.ghi_daily)
        const cfWind = capacityFactor(parcel.wind_ms)
        if (!(cfSolar > 0) || !(cfWind > 0)) return null
        return cfWind > cfSolar ? 'wind' : 'solar'
      })()
    : null
  const parcelOutcome = parcel && parcelTech
    ? plantOutcome({
        tech: parcelTech,
        capacityMw: parcel.area_km2 * 10,
        capacityFactor: parcelTech === 'wind' ? capacityFactor(parcel.wind_ms ?? 0) : solarCf(parcel.ghi_daily),
        iso3: selected?.iso ?? '',
        gridIntensity: selected?.carbon_intensity ?? null,
      })
    : null

  const legendFor = () => {
    if (mode === 'best' && !(view && (sites || cells))) {
      return (
        <div className="flex flex-wrap items-center gap-3 text-xs">
          {(['solar', 'wind', 'hydro'] as Tech[]).map((k) => (
            <span key={k} className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: TECH_COLOR[k] }} />
              {k === 'solar' ? t('score_solar') : k === 'wind' ? t('score_wind') : (ar ? 'مائي (قائم)' : 'hydro (existing)')}
            </span>
          ))}
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#1f2a26]" />
            {ar ? 'بيانات غير متاحة' : 'no data'}
          </span>
        </div>
      )
    }
    const ramp = mode === 'hydro' ? HYDRO : SUITABILITY
    return (
      // direction is pinned left to right so the red end and the word "least" always sit on the same side
      <div className="flex items-center gap-2 text-xs" dir="ltr">
        <span className="text-white/45">{ar ? 'أقل' : 'least'}</span>
        <span className="h-2 w-32 rounded-full" style={{ background: `linear-gradient(90deg, ${ramp.join(',')})` }} />
        <span className="text-white/45">{ar ? 'أفضل' : 'best'}</span>
      </div>
    )
  }

  return (
    <div className="shell py-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="h-title text-3xl sm:text-4xl">{ar ? 'خريطة الملاءمة' : 'Suitability map'}</h1>
          <p className="muted mt-2 max-w-2xl text-sm leading-relaxed">
            {ar
              ? 'كل دولة ملوّنة: الأخضر أفضل مكان، والأحمر أقل مكان ملاءمة. اضغط أي دولة لترى أنسب تقنية لها، وتكلفتها، وطاقتها، ووقودها المُستبدَل، وانبعاثاتها المتجنَّبة.'
              : 'Every country is coloured: green is the best place, red the least suitable. Click a country to see its recommended technology, and its cost, output, displaced fuel and avoided emissions.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {([
            ['best', ar ? 'أنسب تقنية' : 'Best technology'],
            ['suitability', ar ? 'الملاءمة' : 'Suitability'],
            ['solar', t('score_solar')],
            ['wind', t('score_wind')],
            ['hydro', ar ? 'مائي' : 'Hydro'],
          ] as [Mode, string][]).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setMode(k)}
              className={`rounded-xl px-3 py-2 text-xs font-medium transition sm:text-sm ${mode === k ? 'bg-leaf-400 text-forest-950' : 'border border-white/12 text-white/70 hover:bg-white/5'}`}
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
            <svg
              viewBox={view ? `${view.x} ${view.y} ${view.w} ${view.h}` : `0 0 ${world.width} ${world.height}`}
              style={{ background: '#04140f' }}
              className="w-full cursor-crosshair"
              role="img"
              aria-label={ar ? 'خريطة ملاءمة الطاقة المتجددة' : 'Renewable suitability map'}
              onClick={(e) => handleClick(e)}
            >
              <defs>
                <linearGradient id="sweepGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#34d399" stopOpacity="0" />
                  <stop offset="50%" stopColor="#6ee7b7" stopOpacity="0.5" />
                  <stop offset="100%" stopColor="#34d399" stopOpacity="0" />
                </linearGradient>
              </defs>
              <clipPath id="mapView">
                <rect x={view ? view.x : 0} y={view ? view.y : 0} width={view ? view.w : world.width} height={view ? view.h : world.height} />
              </clipPath>
              <rect
                x={view ? view.x : 0}
                y={view ? view.y : 0}
                width={view ? view.w : world.width}
                height={view ? view.h : world.height}
                fill="#04140f"
              />
              <g className="map-in" clipPath="url(#mapView)">
                {world.shapes.map((s) => (
                  <path
                    key={s.iso}
                    d={s.d}
                    fill={fillFor(s)}
                    fillOpacity={view && (sites || cells) ? 0.35 : 1}
                    stroke={selected?.iso === s.iso ? '#f4f7f5' : 'rgba(255,255,255,.10)'}
                    strokeWidth={selected?.iso === s.iso ? 1.6 : 0.4}
                    className="transition-[fill] duration-300 hover:brightness-125"
                    onClick={(e) => { e.stopPropagation(); handleClick(e, s.iso) }}
                  >
                    <title>
                      {s.best
                        ? `${name(s)} · ${s.best === 'solar' ? t('score_solar') : s.best === 'wind' ? t('score_wind') : (ar ? 'مائي' : 'hydro')} · ${s.best_score === null ? t('unavailable') : Math.round(s.best_score)}`
                        : `${name(s)} · ${t('unavailable')}`}
                    </title>
                  </path>
                ))}
              </g>
              {view && sites ? (
                <g className="map-parcels" clipPath="url(#mapView)">
                  {sites.blocks.map((b, i) => {
                    const px = ((b.lon + 180) / 360) * world.width
                    const py = ((90 - b.lat) / 180) * world.height
                    const trueR = ((sites.meta.grid_km ?? 2.2) / 111.32) * (world.width / 360)
                    const r = Math.max(trueR, view.w / 95)
                    return (
                      <circle
                        key={`${b.lon},${b.lat},${i}`}
                        cx={px}
                        cy={py}
                        r={r}
                        fill={shade(b.score / 100, SUITABILITY)}
                        stroke={parcel === b ? '#f4f7f5' : 'none'}
                        strokeWidth={parcel === b ? r * 0.35 : 0}
                        className="cursor-pointer"
                        onClick={(e) => { e.stopPropagation(); setParcel(b) }}
                      >
                        <title>{`${b.lat.toFixed(2)}, ${b.lon.toFixed(2)} · ${Math.round(b.score)}`}</title>
                      </circle>
                    )
                  })}
                </g>
              ) : null}
              {view && !sites && cells ? (
                <g className="map-cells" clipPath="url(#mapView)">
                  {cells.map((c) => {
                    const px = ((c[0] + 180) / 360) * world.width
                    const py = ((90 - c[1]) / 180) * world.height
                    const size = (2 / 360) * world.width
                    return (
                      <rect
                        key={`${c[0]},${c[1]}`}
                        x={px - size / 2}
                        y={py - size / 2}
                        width={size}
                        height={size}
                        fill={shade(solarScoreFromGhi(c[2]) / 100, SUITABILITY)}
                      />
                    )
                  })}
                </g>
              ) : null}
              {!view ? <rect className="map-sweep" x={0} y={0} width={world.width * 0.22} height={world.height} fill="url(#sweepGrad)" opacity={0.16} aria-hidden="true" pointerEvents="none" /> : null}
            </svg>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              {legendFor()}
              {view ? (
                <button onClick={() => pickCountry(null)} className="btn-ghost text-[11px]">
                  {ar ? 'العالم كله' : 'Whole world'}
                </button>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <SourceChip source="NASA POWER" period="2001–2025" kind="reanalysis" href="https://power.larc.nasa.gov/" />
              <SourceChip source="Ember" period="2025" kind="reported" href="https://ember-energy.org/data/yearly-electricity-data/" />
            </div>
          </div>
        </div>

        <aside className="space-y-4">
          {parcel ? (
            <div className="card">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold">{ar ? 'قطعة أرض' : 'Land parcel'}</h2>
                  <p className="muted text-xs" dir="ltr">{parcel.lat.toFixed(2)}, {parcel.lon.toFixed(2)}</p>
                </div>
                <button onClick={() => setParcel(null)} className="btn-ghost text-[11px]">
                  {ar ? 'الدولة' : 'Country'}
                </button>
              </div>

              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                <div><dt className="text-white/45">{ar ? 'الملاءمة' : 'score'}</dt><dd className="num font-semibold">{formatNumber(parcel.score, 1, lang)}</dd></div>
                <div><dt className="text-white/45">{ar ? 'المساحة' : 'area'}</dt><dd className="num">{formatNumber(parcel.area_km2, 0, lang)} km²</dd></div>
                <div><dt className="text-white/45">{ar ? 'الإشعاع' : 'irradiance'}</dt><dd className="num">{formatNumber(parcel.ghi_daily, 2, lang)} kWh/m²/d</dd></div>
                <div><dt className="text-white/45">{ar ? 'الريح ٥٠ م' : 'wind 50 m'}</dt><dd className="num">{typeof parcel.wind_ms === 'number' ? `${formatNumber(parcel.wind_ms, 2, lang)} m/s` : t('unavailable')}</dd></div>
                <div><dt className="text-white/45">{ar ? 'أقرب خط' : 'nearest line'}</dt><dd className="num">{parcel.grid_kv === null || parcel.grid_kv === undefined ? (ar ? 'غير معروف' : 'unknown') : `${formatNumber(parcel.grid_kv, 0, lang)} kV`} · {formatNumber(parcel.grid_km, 1, lang)} km</dd></div>
                <div><dt className="text-white/45">{ar ? 'الطريق' : 'road'}</dt><dd className="num">{formatNumber(parcel.road_km, 1, lang)} km</dd></div>
                <div className="col-span-2"><dt className="text-white/45">{ar ? 'أقرب مدينة' : 'nearest city'}</dt><dd className="num">{parcel.city_km === null ? t('unavailable') : `${formatNumber(parcel.city_km, 1, lang)} km`}</dd></div>
              </dl>

              {parcelTech && parcelOutcome ? (
                <>
                  <p className="mt-3 text-xs">
                    <span className="text-white/45">{ar ? 'أنسب تقنية' : 'best technology'}: </span>
                    <span className="font-semibold">{parcelTech === 'solar' ? t('score_solar') : t('score_wind')}</span>
                  </p>
                  <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                    <div><dt className="text-white/45">{ar ? 'التكلفة' : 'cost'}</dt><dd className="num font-semibold">{formatNumber(parcelOutcome.capexUsdM, 1, lang)} M$</dd></div>
                    <div><dt className="text-white/45">LCOE</dt><dd className="num font-semibold">{formatNumber(parcelOutcome.lcoeUsdPerMwh, 1, lang)} $/MWh</dd></div>
                    <div><dt className="text-white/45">{ar ? 'الطاقة' : 'energy'}</dt><dd className="num font-semibold">{formatNumber(parcelOutcome.annualGwh, 0, lang)} GWh</dd></div>
                    <div><dt className="text-white/45">{ar ? 'وقود مُستبدَل' : 'fuel'}</dt><dd className="num font-semibold">{formatNumber(parcelOutcome.barrelsYear / 1000, 1, lang)}k bbl</dd></div>
                    <div className="col-span-2"><dt className="text-white/45">{ar ? 'انبعاثات متجنَّبة سنويًا' : 'avoided emissions a year'}</dt><dd className="num font-semibold text-leaf-300">{parcelOutcome.avoidedTYear === null ? t('unavailable') : `${formatNumber(parcelOutcome.avoidedTYear, 0, lang)} tCO₂`}</dd></div>
                  </dl>
                </>
              ) : (
                <p className="muted mt-3 text-xs">{t('unavailable')}</p>
              )}
            </div>
          ) : selected ? (
            <div className="card">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold">{name(selected)}</h2>
                  <p className="muted text-xs">
                    {selected.best
                      ? `${ar ? 'أنسب تقنية' : 'best technology'}: ${selected.best === 'solar' ? t('score_solar') : selected.best === 'wind' ? t('score_wind') : (ar ? 'مائي' : 'hydro')}`
                      : t('unavailable')}
                  </p>
                </div>
                <Link to={`/country/${selected.iso}`} className="btn-ghost text-[11px]">{ar ? 'التفاصيل' : 'Details'}</Link>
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
                    ? `هذه الدولة تعتمد على الطاقة المائية فعليًا: ${formatNumber(selected.hydro_share ?? 0, 1, lang)}% من كهربائها. الخريطة تُظهر القائم، وليست تقديرًا لإمكانات مواقع جديدة، لأن حسابها يحتاج تصريف المياه والمنسوب لكل موقع، وهي بيانات غير موصولة في هذا البناء.`
                    : `This country already runs on hydro: ${formatNumber(selected.hydro_share ?? 0, 1, lang)}% of its electricity. The map shows what exists, not a potential estimate for new sites, because that needs per-site river flow and head data, which is not wired into this build.`}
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
          ) : point ? (
            <div className="card">
              <h2 className="text-lg font-semibold">{ar ? 'نقطة مختارة' : 'Selected point'}</h2>
              <p className="muted text-xs" dir="ltr">{point.lat}, {point.lon}</p>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                <div><dt className="text-white/45">{t('score_solar')}</dt><dd className="num">{point.solar === null ? t('unavailable') : Math.round(point.solar)}</dd></div>
                <div><dt className="text-white/45">{t('score_wind')}</dt><dd className="num">{point.wind === null ? t('unavailable') : Math.round(point.wind)}</dd></div>
              </dl>
            </div>
          ) : (
            <div className="card">
              <h2 className="text-lg font-semibold">{ar ? 'اضغط دولة' : 'Click a country'}</h2>
              <p className="muted mt-1 text-xs leading-relaxed">
                {ar
                  ? 'سترى أنسب تقنية هناك، وتكلفة محطة، وطاقتها، ووقودها المُستبدَل، وانبعاثاتها المتجنَّبة.'
                  : 'You will see the best technology there, plus a plant\u2019s cost, output, displaced fuel and avoided emissions.'}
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
                  ? 'الحرارة الأرضية والكتلة الحيوية والمد والجزر والأمواج: لا توجد لها في هذا البناء بيانات شبكية عالمية موثوقة، فتُترك بلا تلوين بدلًا من تقديرها.'
                  : 'Geothermal, biomass, tidal and wave: no defensible global cell-level dataset is wired into this build, so they are left uncoloured rather than estimated.'}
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

      <section className="mt-8">
        <h2 className="text-lg font-semibold">
          {mode === 'best' ? (ar ? 'أقوى الدول' : 'Leading countries') : `${ar ? 'أعلى الدول' : 'Top countries'} · ${mode === 'solar' ? t('score_solar') : mode === 'wind' ? t('score_wind') : mode === 'hydro' ? (ar ? 'مائي' : 'hydro') : (ar ? 'الملاءمة' : 'suitability')}`}
        </h2>
        <ol className="mt-3 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
          {ranked.map((s, i) => {
            const v = valueOf(s, mode)
            return (
              <li key={s.iso}>
                <button
                  onClick={() => pickCountry(s)}
                  className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/8 px-3 py-2 text-start text-xs hover:border-white/20"
                >
                  <span className="flex items-center gap-2">
                    <span className="num text-white/30">{i + 1}</span>
                    <span>{name(s)}</span>
                    {s.best ? <span className="h-2 w-2 rounded-full" style={{ background: TECH_COLOR[s.best] }} /> : null}
                  </span>
                  <span className="num text-white/60">{v === null ? '—' : formatNumber(v, 0, lang)}</span>
                </button>
              </li>
            )
          })}
        </ol>
      </section>
    </div>
  )
}
