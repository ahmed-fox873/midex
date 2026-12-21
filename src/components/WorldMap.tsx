import { useEffect, useRef } from 'react'
import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { asset } from '../lib/data'
import { solarScoreFromGhi } from '../lib/plant'

export type Mark = { lon: number; lat: number; tech: 'solar' | 'wind'; score: number; value: number; iso: string | null }

type Props = {
  tech: 'all' | 'solar' | 'wind'
  selectedIso: string | null
  ar: boolean
  layers: { grid: boolean; roads: boolean; cities: boolean }
  onSelectCountry: (iso: string) => void
  onPickMark: (m: Mark | null) => void
}

type LayerFile = {
  lines: { p: [number, number][]; v: number | null }[]
  substations: [number, number, number | null][]
  roads: { p: [number, number][]; k: string | null }[]
  cities: [number, number, string, string, string?][]
}

const VOLT = ['case', ['<', ['get', 'kv'], 0], '#7c8a85', ['>=', ['get', 'kv'], 300], '#fbbf24', ['>=', ['get', 'kv'], 100], '#2dd4bf', '#94a3b8'] as unknown as maplibregl.ExpressionSpecification

/** Suitability ramp, weakest to strongest, the same one the legend shows. */
const RAMP = ['#b91c1c', '#ea580c', '#eab308', '#84cc16', '#16a34a']
const FILL = ['interpolate', ['linear'], ['get', 's'], 0, RAMP[0], 25, RAMP[1], 50, RAMP[2], 75, RAMP[3], 100, RAMP[4]]

// the wind anchor, identical to scripts/lib/model.mjs so a mark's colour means the same as a score
const windScore = (ms: number) => Math.max(0, Math.min(100, ((ms - 4) / (9 - 4)) * 100))

type Cell = [number, number, number, number]

type Ring = [number, number][]

/** Point in polygon, so a mark only exists where there is land: NASA POWER reports over the ocean too. */
function inRing(lon: number, lat: number, ring: Ring): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

function landIso(lon: number, lat: number, shapes: { iso: string; rings: Ring[]; bbox: [number, number, number, number] }[]): string | null {
  for (const s of shapes) {
    const [a, b, c, d] = s.bbox
    if (lon < a || lon > c || lat < b || lat > d) continue
    for (const r of s.rings) if (inRing(lon, lat, r)) return s.iso
  }
  return null
}

function shapesOf(geo: GeoJSON.FeatureCollection) {
  return geo.features.map((f) => {
    const polys = (f.geometry as GeoJSON.MultiPolygon).coordinates
    const rings = polys.map((poly) => poly[0] as Ring)
    const pts = rings.flat()
    const lons = pts.map((p) => p[0])
    const lats = pts.map((p) => p[1])
    return {
      iso: String(f.properties?.iso),
      rings,
      bbox: [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)] as [number, number, number, number],
    }
  })
}
type Points = { meta: { source: string; generated_at: string }; solar: Cell[]; wind: Cell[] }

/**
 * The world map as a map of candidate areas, not a choropleth.
 *
 * A country is not "a solar country": every measured cell is drawn as its own mark, coloured by how
 * suitable it is, so Egypt's wind corridor and its solar desert are both visible at once. Tapping a
 * mark is what opens its numbers; nothing is printed in a list underneath.
 */
export function WorldMap({ tech, selectedIso, ar, layers, onSelectCountry, onPickMark }: Props) {
  const box = useRef<HTMLDivElement | null>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const cb = useRef({ onSelectCountry, onPickMark })
  cb.current = { onSelectCountry, onPickMark }
  const layersRef = useRef(layers)
  layersRef.current = layers

  useEffect(() => {
    if (!box.current || map.current) return
    const m = new maplibregl.Map({
      container: box.current,
      style: { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#04140f' } }] },
      center: [18, 16],
      zoom: 1.2,
      minZoom: -1,
      maxZoom: 11,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
    })
    map.current = m
    if (new URLSearchParams(window.location.search).has('debug')) (window as unknown as { __map?: unknown }).__map = m
    m.touchZoomRotate.disableRotation()
    m.keyboard.disableRotation()
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right')

    let userMoved = false
    m.on('dragstart', () => { userMoved = true })
    m.on('zoomstart', (e) => { if ((e as { originalEvent?: unknown }).originalEvent) userMoved = true })
    const fitWorld = () => {
      if (userMoved || !box.current || box.current.clientWidth < 40) return
      m.fitBounds([[-178, -56], [178, 76]], { animate: false, padding: 4 })
    }
    fitWorld()

    m.on('load', () => {
      // geography stays legible as an outline; the colour belongs to the marks, not to the country
      Promise.all([
        fetch(asset('data/countries.geojson'), { cache: 'no-store' }).then((r) => r.json() as Promise<GeoJSON.FeatureCollection>),
        fetch(asset('data/points.json'), { cache: 'no-store' }).then((r) => r.json() as Promise<Points>),
      ]).then(([geo, p]) => {
        const shapes = shapesOf(geo)
        m.addSource('countries', { type: 'geojson', data: geo })
        m.addLayer({ id: 'country-hit', type: 'fill', source: 'countries', paint: { 'fill-color': '#000', 'fill-opacity': 0 } })
        m.addLayer({
          id: 'country-line',
          type: 'line',
          source: 'countries',
          paint: { 'line-color': 'rgba(255,255,255,.14)', 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.3, 6, 1] },
        })
        m.addLayer({
          id: 'country-selected',
          type: 'line',
          source: 'countries',
          filter: ['==', ['get', 'iso'], ''],
          paint: { 'line-color': '#f4f7f5', 'line-width': 1.8 },
        })

        // a mark exists only on land: the NASA grid reports over the ocean as well, and an ocean mark
        // is not a candidate area
        const feats = (cells: Cell[], t: 'solar' | 'wind') =>
          cells.flatMap((c) => {
            const iso = landIso(c[0], c[1], shapes)
            if (!iso) return []
            const score = t === 'solar' ? solarScoreFromGhi(c[2]) : windScore(c[2])
            return [{
              type: 'Feature' as const,
              properties: { t, s: Math.round(score * 10) / 10, v: c[2], lon: c[0], lat: c[1], iso },
              geometry: { type: 'Point' as const, coordinates: [c[0], c[1]] },
            }]
          })
        m.addSource('marks-solar', { type: 'geojson', data: { type: 'FeatureCollection', features: feats(p.solar, 'solar') } })
        m.addSource('marks-wind', { type: 'geojson', data: { type: 'FeatureCollection', features: feats(p.wind, 'wind') } })
        for (const [id, color] of [['marks-solar', '#fbbf24'], ['marks-wind', '#2dd4bf']] as [string, string][]) {
          m.addLayer({
            id,
            type: 'circle',
            source: id,
            paint: {
              // colour carries suitability; the ring carries the technology
              'circle-color': FILL as unknown as maplibregl.ExpressionSpecification,
              'circle-radius': ['interpolate', ['linear'], ['zoom'], 0, 1, 3, 2.2, 7, 5, 11, 9],
              'circle-opacity': 0.9,
              'circle-stroke-color': color,
              'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 0, 0.3, 6, 1.1],
              'circle-stroke-opacity': 0.95,
            },
          })
        }
        fitWorld()
        void loadCountryLayers()
      })
    })

    /**
     * The grid, the roads and the cities only exist per country, so the map loads the country in view
     * when it is zoomed in far enough to be useful, and leaves the world view clean.
     */
    let loadedIso: string | null = null
    const empty = { type: 'FeatureCollection' as const, features: [] as unknown[] }
    const ensureSources = () => {
      for (const id of ['wgrid', 'wroads', 'wcities', 'wsubs']) {
        if (!m.getSource(id)) m.addSource(id, { type: 'geojson', data: empty as GeoJSON.FeatureCollection })
      }
      if (!m.getLayer('wroads')) {
        m.addLayer({ id: 'wroads', type: 'line', source: 'wroads', paint: { 'line-color': '#8fa39b', 'line-opacity': 0.45, 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 0.6, 9, 1.6] } })
      }
      if (!m.getLayer('wgrid')) {
        m.addLayer({ id: 'wgrid', type: 'line', source: 'wgrid', paint: { 'line-color': VOLT, 'line-opacity': 0.95, 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 1, 9, 2.4] } })
      }
      if (!m.getLayer('wsubs')) {
        m.addLayer({ id: 'wsubs', type: 'circle', source: 'wsubs', paint: { 'circle-color': VOLT, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 1.8, 9, 3.6] } })
      }
      if (!m.getLayer('wcities')) {
        m.addLayer({ id: 'wcities', type: 'circle', source: 'wcities', paint: { 'circle-color': '#f4f7f5', 'circle-opacity': 0.6, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 1.4, 9, 3] } })
      }
      applyLayerVisibility()
    }

    const loadCountryLayers = async () => {
      if (m.getZoom() < 4.5) return
      const centre = m.getCenter()
      const hit = m.queryRenderedFeatures(m.project(centre), { layers: ['country-hit'] })[0]
      const iso = hit ? String(hit.properties?.iso) : null
      if (!iso || iso === loadedIso) return
      loadedIso = iso
      ensureSources()
      try {
        const res = await fetch(asset(`data/layers/${iso}.json`), { cache: 'no-store' })
        if (!res.ok) throw new Error(String(res.status))
        const d = (await res.json()) as LayerFile
        ;(m.getSource('wgrid') as maplibregl.GeoJSONSource).setData({
          type: 'FeatureCollection',
          features: d.lines.map((l) => ({ type: 'Feature' as const, properties: { kv: l.v == null ? -1 : l.v / 1000 }, geometry: { type: 'LineString' as const, coordinates: l.p } })),
        })
        ;(m.getSource('wsubs') as maplibregl.GeoJSONSource).setData({
          type: 'FeatureCollection',
          features: d.substations.map(([lon, lat, v]) => ({ type: 'Feature' as const, properties: { kv: v == null ? -1 : v / 1000 }, geometry: { type: 'Point' as const, coordinates: [lon, lat] } })),
        })
        ;(m.getSource('wroads') as maplibregl.GeoJSONSource).setData({
          type: 'FeatureCollection',
          features: d.roads.map((r) => ({ type: 'Feature' as const, properties: { k: r.k }, geometry: { type: 'LineString' as const, coordinates: r.p } })),
        })
        ;(m.getSource('wcities') as maplibregl.GeoJSONSource).setData({
          type: 'FeatureCollection',
          features: d.cities.map(([lon, lat, name]) => ({ type: 'Feature' as const, properties: { name }, geometry: { type: 'Point' as const, coordinates: [lon, lat] } })),
        })
      } catch {
        loadedIso = null
      }
    }

    const applyLayerVisibility = () => {
      const want: [string, boolean][] = [['wgrid', layersRef.current.grid], ['wsubs', layersRef.current.grid], ['wroads', layersRef.current.roads], ['wcities', layersRef.current.cities]]
      for (const [id, on] of want) if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none')
    }
    layersRef.current = layers

    m.on('moveend', () => { void loadCountryLayers() })

    m.on('click', (e) => {
      // a mark is one or two pixels wide at world zoom, so a finger gets a tolerance and the nearest
      // mark inside it wins; otherwise tapping a dot on a phone would be a game of chance
      const pad = 14
      const near = m.queryRenderedFeatures(
        [[e.point.x - pad, e.point.y - pad], [e.point.x + pad, e.point.y + pad]],
        { layers: ['marks-solar', 'marks-wind'] },
      )
      const ranked = near
        .map((f) => {
          const g = f.geometry as GeoJSON.Point
          const p = m.project(g.coordinates as [number, number])
          return { f, d: Math.hypot(p.x - e.point.x, p.y - e.point.y) }
        })
        .sort((a, b) => a.d - b.d)
      const hit = ranked[0]?.f
      if (hit) {
        const p = hit.properties ?? {}
        cb.current.onPickMark({
          lon: Number(p.lon),
          lat: Number(p.lat),
          tech: String(p.t) === 'wind' ? 'wind' : 'solar',
          score: Number(p.s),
          value: Number(p.v),
          iso: p.iso ? String(p.iso) : null,
        })
        return
      }
      const country = m.queryRenderedFeatures(e.point, { layers: ['country-hit'] })[0]
      if (country) cb.current.onSelectCountry(String(country.properties?.iso))
    })
    for (const id of ['marks-solar', 'marks-wind']) {
      m.on('mousemove', id, () => { m.getCanvas().style.cursor = 'pointer' })
      m.on('mouseleave', id, () => { m.getCanvas().style.cursor = '' })
    }

    const ro = new ResizeObserver(() => { m.resize(); fitWorld() })
    ro.observe(box.current)
    return () => {
      ro.disconnect()
      m.remove()
      map.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const m = map.current
    if (!m) return
    const apply = () => {
      for (const [id, on] of [['marks-solar', tech !== 'wind'], ['marks-wind', tech !== 'solar']] as [string, boolean][]) {
        if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none')
      }
    }
    if (m.loaded()) apply()
    else m.once('load', apply)
  }, [tech])

  useEffect(() => {
    const m = map.current
    if (!m) return
    const apply = () => {
      for (const [id, on] of [['wgrid', layers.grid], ['wsubs', layers.grid], ['wroads', layers.roads], ['wcities', layers.cities]] as [string, boolean][]) {
        if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none')
      }
    }
    if (m.loaded()) apply()
    else m.once('load', apply)
  }, [layers])

  useEffect(() => {
    const m = map.current
    if (!m) return
    const apply = () => {
      if (m.getLayer('country-selected')) m.setFilter('country-selected', ['==', ['get', 'iso'], selectedIso ?? ''])
    }
    if (m.loaded()) apply()
    else m.once('load', apply)
  }, [selectedIso])

  return <div ref={box} className="midex-map h-[62vh] min-h-[320px] w-full sm:h-[520px]" aria-label={ar ? 'خريطة المواقع المرشحة' : 'Map of candidate areas'} />
}
