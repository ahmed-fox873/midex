import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'
import { asset, formatNumber } from '../lib/data'
import { SourceChip } from '../components/Provenance'
import { Skeleton } from '../components/Skeleton'

type Shape = {
  iso: string; name_en: string; name_ar: string | null; d: string
  solar: number | null; wind: number | null; solar_cells: number; wind_cells: number; solar_insolation: number | null
  rankable: boolean; sovereign: string
}
type WorldFile = { width: number; height: number; meta: { source: string; scores: { method_version: string; grid_date: string; generated_at?: string } }; shapes: Shape[] }
type PointCell = [number, number, number, number] // lon, lat, value, samples

type PointData = { meta: { source: string; generated_at: string }; solar: PointCell[]; wind: PointCell[] }

let pointCache: PointData | null = null
async function loadPoints(): Promise<PointData> {
  if (pointCache) return pointCache
  const res = await fetch(asset('data/points.json'))
  pointCache = (await res.json()) as PointData
  return pointCache
}

const RAMP = {
  solar: ['#0e2a22', '#3f6f3a', '#c8a52b', '#fbbf24'],
  wind: ['#0e2a22', '#155e5a', '#14b8a6', '#7dd3fc'],
}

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
  const [world, setWorld] = useState<WorldFile | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tech, setTech] = useState<'solar' | 'wind'>(() => {
    // a shared link can open straight on the wind tab
    const fromUrl = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('tech') : null
    return fromUrl === 'wind' ? 'wind' : 'solar'
  })
  const [selected, setSelected] = useState<Shape | null>(null)
  const [point, setPoint] = useState<{ lon: number; lat: number; solar: number | null; wind: number | null; n: number } | null>(null)

  useMemo(() => {
    fetch(asset('data/world.json'))
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: WorldFile) => setWorld(d))
      .catch((e: Error) => setError(e.message))
  }, [])

  const ranked = useMemo(() => {
    if (!world) return []
    // a rank needs a sovereign state and at least 16 land cells, otherwise a two cell top quartile
    // would be presented as a national position
    return [...world.shapes]
      .filter((s) => s.rankable)
      .filter((s) => (tech === 'solar' ? s.solar_cells : s.wind_cells) >= 16)
      .filter((s) => (tech === 'solar' ? s.solar : s.wind) !== null)
      .sort((a, b) => {
        const av = Number(tech === 'solar' ? a.solar : a.wind)
        const bv = Number(tech === 'solar' ? b.solar : b.wind)
        if (bv !== av) return bv - av
        // inside a clipped group, order by the insolation that produced the score
        return Number(b.solar_insolation ?? 0) - Number(a.solar_insolation ?? 0)
      })
      .slice(0, 14)
  }, [world, tech])

  const name = (s: Shape) => (lang === 'ar' && s.name_ar ? s.name_ar : s.name_en)

  async function handleClick(e: React.MouseEvent<SVGElement>, iso?: string) {
    if (iso) {
      const shape = world?.shapes.find((s) => s.iso === iso) ?? null
      setSelected(shape)
      return
    }
    if (!world) return
    const el = e.currentTarget
    const svg = (el.ownerSVGElement ?? el) as SVGSVGElement
    const rect = svg.getBoundingClientRect()
    const x = ((e.clientX - rect.left) / rect.width) * world.width
    const y = ((e.clientY - rect.top) / rect.height) * world.height
    const lon = (x / world.width) * 360 - 180
    const lat = 90 - (y / world.height) * 180
    const data = await loadPoints()
    const nearest = (cells: PointCell[]) => {
      let best: PointCell | null = null
      let bestD = Infinity
      for (const c of cells) {
        const d = (c[0] - lon) ** 2 + (c[1] - lat) ** 2
        if (d < bestD) { bestD = d; best = c }
      }
      return best
    }
    const s = nearest(data.solar)
    const w = nearest(data.wind)
    setPoint({ lon, lat, solar: s ? s[2] : null, wind: w ? w[2] : null, n: s ? s[3] : 0 })
    setSelected(null)
  }

  if (error) return <div className="shell py-16 text-sm text-white/60">{t('error')}</div>

  return (
    <div className="shell py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="h-title text-3xl sm:text-4xl">{lang === 'ar' ? 'خريطة الموارد' : 'Resource map'}</h1>
          <p className="muted mt-2 max-w-2xl text-sm">
            {lang === 'ar'
              ? 'كل دولة ملوّنة بقوة موردها من شبكة NASA POWER. اضغط أي دولة لترى أرقامها، أو اضغط أي نقطة على الخريطة لترى أقرب خلية بيانات.'
              : 'Each country is coloured by its resource strength from the NASA POWER grid. Click a country for its numbers, or click any point on the map for the nearest data cell.'}
          </p>
        </div>
        <div className="flex gap-2">
          {(['solar', 'wind'] as const).map((k) => (
            <button
              key={k}
              onClick={() => setTech(k)}
              className={`rounded-xl px-4 py-2 text-sm font-medium transition ${tech === k ? 'bg-leaf-400 text-forest-950' : 'border border-white/12 text-white/70 hover:bg-white/5'}`}
            >
              {k === 'solar' ? t('score_solar') : t('score_wind')}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="card self-start p-3 sm:p-4">
          {!world ? (
            <Skeleton className="h-[300px] w-full" />
          ) : (
            <svg
              viewBox={`0 0 ${world.width} ${world.height}`}
              className="w-full cursor-crosshair"
              role="img"
              aria-label={lang === 'ar' ? 'خريطة العالم لقوة الموارد' : 'World resource map'}
              onClick={(e) => handleClick(e)}
            >
              <defs>
                <linearGradient id="sweepGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#34d399" stopOpacity="0" />
                  <stop offset="50%" stopColor="#6ee7b7" stopOpacity="0.5" />
                  <stop offset="100%" stopColor="#34d399" stopOpacity="0" />
                </linearGradient>
              </defs>
              <rect width={world.width} height={world.height} fill="#04140f" />
              <g className="map-in">
              {world.shapes.map((s) => {
                const v = tech === 'solar' ? s.solar : s.wind
                const cells = tech === 'solar' ? s.solar_cells : s.wind_cells
                const fill = !s.rankable ? '#1f2a26' : v === null ? '#1b2b25' : shade(v / 100, RAMP[tech])
                return (
                  <path
                    key={s.iso}
                    d={s.d}
                    fill={fill}
                    stroke={selected?.iso === s.iso ? '#f4f7f5' : 'rgba(255,255,255,.10)'}
                    strokeWidth={selected?.iso === s.iso ? 1.6 : 0.4}
                    className="transition-[fill] duration-300 hover:brightness-125"
                    onClick={(e) => { e.stopPropagation(); handleClick(e, s.iso) }}
                  >
                    <title>
                      {s.rankable
                        ? `${name(s)} · ${v === null ? t('unavailable') : Math.round(v)}/100 · ${cells} ${t('cells')}`
                        : `${name(s)} · ${lang === 'ar' ? 'إقليم تابع، غير مدرج في الترتيب' : 'territory, not ranked'}`}
                    </title>
                  </path>
                )
              })}
              </g>
              <rect className="map-sweep" x={0} y={0} width={world.width * 0.22} height={world.height} fill="url(#sweepGrad)" opacity={0.16} aria-hidden="true" pointerEvents="none" />
            </svg>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="text-white/45">0</span>
              <span className="h-2 w-32 rounded-full" style={{ background: `linear-gradient(90deg, ${RAMP[tech].join(',')})` }} />
              <span className="text-white/45">100</span>
            </div>
            <SourceChip source="NASA POWER" period="2001–2025" kind="reanalysis" />
            <SourceChip source="NASA POWER" period="computed score" kind="computed" />
          </div>
        </div>

        <div className="space-y-4">
          {point && (
            <div className="card">
              <div className="text-xs text-white/45">
                {formatNumber(point.lat, 1, lang)}°, {formatNumber(point.lon, 1, lang)}°
              </div>
              <div className="mt-2 grid grid-cols-2 gap-3">
                <div>
                  <div className="text-xs text-white/55">{t('solar_resource')}</div>
                  <div className="num text-lg font-semibold">{point.solar === null ? t('unavailable') : `${formatNumber(point.solar, 1, lang)}`}</div>
                  <div className="text-[11px] text-white/40">kWh/m²/day</div>
                </div>
                <div>
                  <div className="text-xs text-white/55">{t('wind_resource')}</div>
                  <div className="num text-lg font-semibold">{point.wind === null ? t('unavailable') : `${formatNumber(point.wind, 1, lang)}`}</div>
                  <div className="text-[11px] text-white/40">m/s</div>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <SourceChip source="NASA POWER" period="2001–2025" kind="reanalysis" />
              </div>
              <p className="muted mt-2 text-[11px]">
                {lang === 'ar' ? 'أقرب خلية على شبكة درجتين، وليست قياسًا في الموقع.' : 'Nearest 2 degree cell, not a measurement at the site.'}
              </p>
            </div>
          )}

          {selected && (
            <div className="card">
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-lg font-semibold">{name(selected)}</h2>
                <Link to={`/country/${selected.iso}`} className="text-xs text-leaf-300 hover:underline">
                  {lang === 'ar' ? 'التفاصيل' : 'Details'}
                </Link>
              </div>
              <div className="mt-3 space-y-3">
                <div>
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="text-white/65">{t('score_solar')}</span>
                    <span className="num font-semibold">{selected.solar === null ? t('unavailable') : `${formatNumber(selected.solar, 1, lang)}/100`}</span>
                  </div>
                  <div className="text-[11px] text-white/40">{selected.solar_cells} {t('cells')}</div>
                  {selected.solar_cells > 0 && selected.solar_cells < 12 ? (
                    <div className="mt-1"><span className="chip chip-warn">{lang === 'ar' ? 'عدد الخلايا قليل' : 'few cells'}</span></div>
                  ) : null}
                </div>
                <div>
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="text-white/65">{t('score_wind')}</span>
                    <span className="num font-semibold">{selected.wind === null ? t('unavailable') : `${formatNumber(selected.wind, 1, lang)}/100`}</span>
                  </div>
                  <div className="text-[11px] text-white/40">{selected.wind_cells} {t('cells')}</div>
                  {selected.wind_cells > 0 && selected.wind_cells < 12 ? (
                    <div className="mt-1"><span className="chip chip-warn">{lang === 'ar' ? 'عدد الخلايا قليل' : 'few cells'}</span></div>
                  ) : null}
                </div>
              </div>
              {tech === 'solar' && selected.solar !== null && selected.solar >= 99.95 && selected.solar_insolation ? (
                <p className="muted mt-2 text-[11px]">
                  {lang === 'ar' ? 'الإشعاع السنوي لأفضل ٢٥٪:' : 'Annual insolation over the best 25%:'} <span className="num">{formatNumber(selected.solar_insolation, 0, lang)}</span> kWh/m²/yr
                </p>
              ) : null}
              {!selected.rankable ? (
                <p className="muted mt-2 text-[11px]">{lang === 'ar' ? 'إقليم تابع، غير مدرج في الترتيب.' : 'Territory, not ranked.'}</p>
              ) : (tech === 'solar' ? selected.solar_cells : selected.wind_cells) < 16 ? (
                <p className="muted mt-2 text-[11px]">{lang === 'ar' ? 'العينة صغيرة جدًا للترتيب (أقل من ١٦ خلية).' : 'Sample too small to rank (fewer than 16 cells).'}</p>
              ) : null}
              <p className="muted mt-3 text-[11px]">{t('disclaimer')}</p>
            </div>
          )}

          <div className="card">
            <h3 className="text-sm font-semibold">
              {lang === 'ar' ? 'أعلى الدول' : 'Top countries'} · {tech === 'solar' ? t('score_solar') : t('score_wind')}
            </h3>
            <ol className="mt-3 space-y-1.5">
              {ranked.map((s, i) => {
                const v = tech === 'solar' ? s.solar : s.wind
                return (
                  <li key={s.iso}>
                    <button
                      onClick={() => setSelected(s)}
                      className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-start text-xs hover:bg-white/6 ${selected?.iso === s.iso ? 'bg-white/8' : ''}`}
                    >
                      <span className="flex items-center gap-2">
                        <span className="w-4 text-white/35">{i + 1}</span>
                        <span>{name(s)}</span>
                      </span>
                      <span className="num text-white/60">
                        {v === null ? '—' : formatNumber(v, 1, lang)}
                        {tech === 'solar' && v !== null && v >= 99.95 && s.solar_insolation ? (
                          <span className="ms-1 text-[10px] text-white/35">{formatNumber(s.solar_insolation, 0, lang)}</span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ol>
            {tech === 'wind' ? (
              <p className="muted mt-2 text-[11px]">
                {lang === 'ar'
                  ? 'سعة الرياح محسوبة عند ارتفاع محور 94 مترًا، وهي افتراض معلن وليست قياسًا.'
                  : 'Wind capacity factor is computed at a stated 94 m hub height; that is an assumption, not a measurement.'}
              </p>
            ) : null}
            <Link to="/methodology" className="mt-2 inline-block text-[11px] text-leaf-300 hover:underline">
              {t('screening_title')}
            </Link>
          </div>
        </div>
      </div>

      {world && (
        <p className="muted mt-6 text-[11px]">
          {world.meta.source} · {lang === 'ar' ? 'إصدار المنهجية' : 'method version'} {world.meta.scores.method_version} · {lang === 'ar' ? 'تاريخ الشبكة' : 'grid date'} {world.meta.scores.grid_date}
          {world.meta.scores.generated_at ? ` · ${lang === 'ar' ? 'بُني في' : 'built'} ${new Date(world.meta.scores.generated_at).toISOString().slice(0, 16).replace('T', ' ')}Z` : ''}
        </p>
      )}
    </div>
  )
}
