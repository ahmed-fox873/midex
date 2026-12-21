import { useEffect, useRef } from 'react'
import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { asset } from '../lib/data'

export type BlockLike = { lon: number; lat: number; area_km2: number; score: number | null; ghi_daily: number | null; wind_ms?: number | null; grid_kv: number | null; grid_class: string | null }
type Line = { p: [number, number][]; v: number | null }
type Road = { p: [number, number][]; k: string | null }

type Props<B extends BlockLike> = {
  iso3: string
  bbox: [number, number, number, number]
  blocks: B[]
  listed: B[]
  active: B | null
  layers: { lines: Line[]; substations: [number, number, number | null][]; roads: Road[]; cities: [number, number, string, string, string?][] } | null
  show: { grid: boolean; roads: boolean; cities: boolean }
  ar: boolean
  onPick: (b: B | null) => void
  /** tells the page whether this country drew a river layer, so the legend only explains lines that exist */
  onHydro?: (v: boolean) => void
  /** the current view, so the page can say how many parcels the reader is actually looking at */
  onView?: (b: [number, number, number, number]) => void
}

// -1 stands for an untagged line, so the paint expression never has to compare against null
const VOLT = ['case', ['<', ['get', 'kv'], 0], '#7c8a85', ['>=', ['get', 'kv'], 300], '#fbbf24', ['>=', ['get', 'kv'], 100], '#2dd4bf', '#94a3b8'] as unknown as maplibregl.ExpressionSpecification

/**
 * The country's candidate land as a real map: vector tiles of our own, no tile server, so a country
 * can be opened at street-level zoom without the rasterising failure that a whole-world SVG hit.
 */
export function CountryMap<B extends BlockLike>({ iso3, bbox, blocks, listed, active, layers, show, ar, onPick, onHydro, onView }: Props<B>) {
  const box = useRef<HTMLDivElement | null>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const popup = useRef<maplibregl.Popup | null>(null)
  const cb = useRef({ onPick, ar })
  cb.current = { onPick, ar }

  useEffect(() => {
    if (!box.current || map.current) return
    const m = new maplibregl.Map({
      container: box.current,
      style: { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#04140f' } }] },
      center: [(bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2],
      zoom: 4,
      minZoom: 1,
      maxZoom: 12,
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
    popup.current = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 8, className: 'midex-tip' })

    const pad: [number, number, number, number] = [bbox[0], bbox[1], bbox[2], bbox[3]]
    const fit = () => m.fitBounds([[pad[0], pad[1]], [pad[2], pad[3]]], { animate: false, padding: 16 })
    const reportView = () => {
      if (!onView) return
      const b = m.getBounds()
      onView([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()])
    }
    m.on('moveend', reportView)
    m.once('load', reportView)

    m.on('load', () => {
      fetch(asset('data/countries.geojson'), { cache: 'no-store' })
        .then((r) => r.json())
        .then((geo: GeoJSON.FeatureCollection) => {
          const outline = { type: 'FeatureCollection' as const, features: geo.features.filter((f) => f.properties?.iso === iso3) }
          m.addSource('outline', { type: 'geojson', data: outline })
          // the land goes underneath everything else, or it paints over the parcels and the grid:
          // this fetch resolves after the data layers are added, so the order has to be stated
          const under = m.getLayer('roads') ? 'roads' : undefined
          m.addLayer({ id: 'outline-fill', type: 'fill', source: 'outline', paint: { 'fill-color': '#0d2418', 'fill-opacity': 0.95 } }, under)
          m.addLayer({ id: 'outline-line', type: 'line', source: 'outline', paint: { 'line-color': 'rgba(255,255,255,.25)', 'line-width': 1 } }, under)
        })

      const lineFeats = (layers?.lines ?? []).map((l) => ({
        type: 'Feature' as const,
        properties: { v: l.v, kv: l.v == null ? -1 : l.v / 1000 },
        geometry: { type: 'LineString' as const, coordinates: l.p },
      }))
      const roadFeats = (layers?.roads ?? []).map((r) => ({
        type: 'Feature' as const,
        properties: { k: r.k },
        geometry: { type: 'LineString' as const, coordinates: r.p },
      }))
      // the roads are the bulk of a country's geometry and only matter once the reader is close in, so
      // they arrive in their own file the first time the map is zoomed past the country scale
      let roadsLoaded = false
      const loadRoads = () => {
        if (roadsLoaded || !m.getSource('roads')) return
        roadsLoaded = true
        fetch(asset(`data/layers/${iso3}-roads.json`))
          .then((r) => (r.ok ? r.json() : { roads: [] }))
          .then((d: { roads?: { p: [number, number][]; k: string | null }[] }) => {
            const src = m.getSource('roads') as maplibregl.GeoJSONSource | undefined
            src?.setData({
              type: 'FeatureCollection',
              features: (d.roads ?? []).map((r) => ({ type: 'Feature' as const, properties: { k: r.k }, geometry: { type: 'LineString' as const, coordinates: r.p } })),
            })
          })
          .catch(() => { roadsLoaded = false })
      }
      m.addSource('roads', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      m.addLayer({
        id: 'roads',
        type: 'line',
        source: 'roads',
        layout: { visibility: show.roads ? 'visible' : 'none' },
        paint: { 'line-color': '#8fa39b', 'line-opacity': 0.5, 'line-width': ['interpolate', ['linear'], ['zoom'], 3, 0.4, 8, 1.4] },
      })
      m.on('zoomend', () => { if ((m.getZoom() ?? 0) >= 5.5) loadRoads() })
      if ((m.getZoom() ?? 0) >= 5.5) loadRoads()
      m.addSource('grid', { type: 'geojson', data: { type: 'FeatureCollection', features: lineFeats } })
      m.addLayer({
        id: 'grid',
        type: 'line',
        source: 'grid',
        layout: { visibility: show.grid ? 'visible' : 'none' },
        paint: { 'line-color': VOLT, 'line-opacity': 0.95, 'line-width': ['interpolate', ['linear'], ['zoom'], 3, 1.1, 6, 1.6, 9, 2.6, 12, 3.6] },
      })
      m.addSource('subs', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: (layers?.substations ?? []).map(([lon, lat, v]) => ({ type: 'Feature' as const, properties: { v, kv: v == null ? -1 : v / 1000 }, geometry: { type: 'Point' as const, coordinates: [lon, lat] } })),
        },
      })
      m.addLayer({
        id: 'subs',
        type: 'circle',
        source: 'subs',
        layout: { visibility: show.grid ? 'visible' : 'none' },
        paint: { 'circle-color': '#04140f', 'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 2, 9, 4.2], 'circle-stroke-color': VOLT, 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 3, 1.1, 9, 1.8] },
      })
      m.addSource('cities', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: (layers?.cities ?? []).map(([lon, lat, name]) => ({ type: 'Feature' as const, properties: { name }, geometry: { type: 'Point' as const, coordinates: [lon, lat] } })),
        },
      })
      m.addLayer({
        id: 'cities',
        type: 'circle',
        source: 'cities',
        layout: { visibility: show.cities ? 'visible' : 'none' },
        paint: { 'circle-color': '#f4f7f5', 'circle-opacity': 0.6, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 1.2, 9, 3] },
      })

      const pt = (b: B, i: number, on: boolean) => ({
        type: 'Feature' as const,
        properties: { i, on: on ? 1 : 0 },
        geometry: { type: 'Point' as const, coordinates: [b.lon, b.lat] },
      })
      m.addSource('parcels', { type: 'geojson', data: { type: 'FeatureCollection', features: blocks.map((b, i) => pt(b, i, false)) } })
      m.addLayer({
        id: 'parcels',
        type: 'circle',
        source: 'parcels',
        paint: {
          'circle-color': '#4ade80',
          'circle-opacity': 0.5,
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 2.4, 7, 4.4, 11, 6.5],
        },
      })
      // River reaches: a different kind of thing from the land, so a different visual language -
      // thin cyan lines with no fill, and flagged reaches (a known structure or a large fall) dashed
      // and amber, so the map carries the same distinction the table carries.
      fetch(asset(`data/hydro/${iso3}.json`))
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then((h: { reaches: { p: [number, number][]; flag?: string; mw: number }[] }) => {
          if (!map.current) return
          const feats = (h.reaches ?? []).map((r2) => ({
            type: 'Feature' as const,
            properties: { flag: r2.flag ?? '', mw: r2.mw },
            geometry: { type: 'LineString' as const, coordinates: r2.p },
          }))
          const src = { type: 'geojson' as const, data: { type: 'FeatureCollection' as const, features: feats } }
          map.current.addSource('hydro', src)
          // a dark casing under the water line: without it the river and the teal 100-300 kV grid
          // lines read as the same kind of mark, which is exactly what a reader complained about
          map.current.addLayer({
            id: 'hydro-case',
            type: 'line',
            source: 'hydro',
            paint: { 'line-color': '#04140f', 'line-width': ['interpolate', ['linear'], ['zoom'], 3, 3.6, 8, 6.4], 'line-opacity': 0.85 },
          })
          map.current.addLayer({
            id: 'hydro',
            type: 'line',
            source: 'hydro',
            filter: ['==', ['get', 'flag'], ''],
            paint: { 'line-color': '#3b82f6', 'line-width': ['interpolate', ['linear'], ['zoom'], 3, 1.8, 8, 3.4], 'line-opacity': 1 },
          })
          map.current.addLayer({
            id: 'hydro-flag',
            type: 'line',
            source: 'hydro',
            filter: ['!=', ['get', 'flag'], ''],
            paint: { 'line-color': '#c084fc', 'line-width': ['interpolate', ['linear'], ['zoom'], 3, 2.6, 8, 4.6], 'line-opacity': 1, 'line-dasharray': [2, 1] },
          })
          // above the parcel dots: the river is the feature a reader looks for first, and it must
          // not be swallowed by the land layer
          map.current.moveLayer('hydro-case', 'listed')
          map.current.moveLayer('hydro', 'listed')
          map.current.moveLayer('hydro-flag', 'listed')
          onHydro?.(true)
        })
        .catch(() => { onHydro?.(false) /* no hydro layer for this country: nothing is drawn, and nothing is claimed */ })

      m.addSource('listed', { type: 'geojson', data: { type: 'FeatureCollection', features: listed.map((b, i) => pt(b, i, true)) } })
      m.addLayer({
        id: 'listed',
        type: 'circle',
        source: 'listed',
        paint: {
          'circle-color': '#eafff5',
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 3, 8, 6],
          'circle-stroke-color': '#04140f',
          'circle-stroke-width': 1,
        },
      })
      fit()
    })

    m.on('click', 'parcels', (e) => {
      const i = Number(e.features?.[0]?.properties?.i)
      if (Number.isFinite(i)) cb.current.onPick(blocks[i] ?? null)
    })
    m.on('click', 'listed', (e) => {
      const i = Number(e.features?.[0]?.properties?.i)
      if (Number.isFinite(i)) cb.current.onPick(listed[i] ?? null)
    })
    m.on('click', (e) => {
      const hit = m.queryRenderedFeatures(e.point, { layers: ['grid', 'subs', 'roads', 'cities'] })[0]
      if (!hit) return
      const p = hit.properties ?? {}
      const text = hit.layer.id === 'grid' || hit.layer.id === 'subs'
        ? `${cb.current.ar ? 'خط' : 'line'} · ${p.v ? `${p.v} kV` : (cb.current.ar ? 'الجهد غير معروف' : 'voltage unknown')}`
        : hit.layer.id === 'roads'
          ? `${cb.current.ar ? 'طريق' : 'road'} · ${p.k ?? ''}`
          : `${p.name ?? ''}`
      popup.current?.setLngLat(e.lngLat).setHTML(`<span dir="auto">${text}</span>`).addTo(m)
    })
    for (const id of ['parcels', 'listed']) {
      m.on('mousemove', id, () => { m.getCanvas().style.cursor = 'pointer' })
      m.on('mouseleave', id, () => { m.getCanvas().style.cursor = '' })
    }

    const ro = new ResizeObserver(() => m.resize())
    ro.observe(box.current)
    return () => {
      ro.disconnect()
      popup.current?.remove()
      m.remove()
      map.current = null
    }
    // the map is built once per country; the effects below update what changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [iso3])

  useEffect(() => {
    const m = map.current
    if (!m) return
    const apply = () => {
      for (const [id, on] of [['grid', show.grid], ['subs', show.grid], ['roads', show.roads], ['cities', show.cities]] as [string, boolean][]) {
        if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none')
      }
    }
    if (m.loaded()) apply()
    else m.once('load', apply)
  }, [show])

  useEffect(() => {
    const m = map.current
    if (!m) return
    const apply = () => {
      const src = m.getSource('listed') as maplibregl.GeoJSONSource | undefined
      src?.setData({
        type: 'FeatureCollection',
        features: listed.map((b, i) => ({ type: 'Feature' as const, properties: { i, on: 1 }, geometry: { type: 'Point' as const, coordinates: [b.lon, b.lat] } })),
      })
    }
    if (m.loaded()) apply()
    else m.once('load', apply)
  }, [listed])

  return <div ref={box} className="midex-map h-[58vh] min-h-[300px] w-full sm:h-[460px]" aria-label={ar ? 'خريطة المواقع المرشحة' : 'Map of candidate sites'} data-active={active ? `${active.lat},${active.lon}` : ''} />
}
