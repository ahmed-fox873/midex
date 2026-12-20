import { useEffect, useRef } from 'react'
import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { asset } from '../lib/data'

type Mode = 'best' | 'suitability' | 'solar' | 'wind' | 'hydro'

type Props = {
  mode: Mode
  selectedIso: string | null
  readyIsos: string[]
  ar: boolean
  tipFor: (iso: string) => string
  onSelect: (iso: string) => void
  onPoint: (lon: number, lat: number) => void
}

/**
 * The world map as a real map: WebGL rendering through MapLibre, so pinch and scroll zoom, drag to
 * pan and tap to open all come from the map engine rather than from a drawn picture.
 *
 * There is no tile server behind it. The countries are our own GeoJSON, drawn over a plain
 * background, which keeps the site offline-capable and keeps every colour ours.
 */
export function WorldMap({ mode, selectedIso, readyIsos, ar, tipFor, onSelect, onPoint }: Props) {
  const box = useRef<HTMLDivElement | null>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const popup = useRef<maplibregl.Popup | null>(null)
  const handlers = useRef({ onSelect, onPoint, tipFor, ar })
  handlers.current = { onSelect, onPoint, tipFor, ar }

  useEffect(() => {
    if (!box.current || map.current) return
    const m = new maplibregl.Map({
      container: box.current,
      style: {
        version: 8,
        sources: {},
        layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#04140f' } }],
      },
      center: [18, 16],
      zoom: 1.2,
      // a phone is narrower than the world, so the overview zoom has to go below the usual floor
      minZoom: -1,
      maxZoom: 9,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      renderWorldCopies: true,
    })
    map.current = m
    // the whole world has to be visible on a phone, not a crop of it, and the map must not snap back
    // to the overview once someone has moved it themselves
    let userMoved = false
    m.on('dragstart', () => { userMoved = true })
    m.on('zoomstart', (e) => { if ((e as { originalEvent?: unknown }).originalEvent) userMoved = true })
    const fitWorld = () => {
      if (userMoved || !box.current || box.current.clientWidth < 40) return
      m.fitBounds([[-178, -56], [178, 76]], { animate: false, padding: 4 })
    }
    fitWorld()
    m.touchZoomRotate.disableRotation()
    m.keyboard.disableRotation()
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right')

    popup.current = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 10, className: 'midex-tip' })

    m.on('load', () => {
      fetch(asset('data/countries.geojson'), { cache: 'no-store' })
        .then((r) => r.json())
        .then((geo) => {
          m.addSource('countries', { type: 'geojson', data: geo })
          m.addLayer({
            id: 'country-fill',
            type: 'fill',
            source: 'countries',
            paint: { 'fill-color': ['get', 'c_best'], 'fill-opacity': 0.95 },
          })
          m.addLayer({
            id: 'country-line',
            type: 'line',
            source: 'countries',
            paint: { 'line-color': 'rgba(255,255,255,.16)', 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.4, 6, 1.2] },
          })
          m.addLayer({
            id: 'country-selected',
            type: 'line',
            source: 'countries',
            filter: ['==', ['get', 'iso'], ''],
            paint: { 'line-color': '#f4f7f5', 'line-width': 2 },
          })
          m.addSource('ready', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
          m.addLayer({
            id: 'ready-dots',
            type: 'circle',
            source: 'ready',
            paint: {
              'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, 1.6, 5, 3.4, 9, 5],
              'circle-color': '#f4f7f5',
              'circle-stroke-color': '#04140f',
              'circle-stroke-width': 0.8,
            },
          })
          const feats = (geo as GeoJSON.FeatureCollection).features
            .filter((f) => readyIsos.includes(String(f.properties?.iso)))
            .map((f) => {
              const pts = (f.geometry as GeoJSON.MultiPolygon).coordinates.flat(2)
              const lon = pts.reduce((s, p) => s + p[0], 0) / pts.length
              const lat = pts.reduce((s, p) => s + p[1], 0) / pts.length
              return { type: 'Feature' as const, properties: { iso: f.properties?.iso }, geometry: { type: 'Point' as const, coordinates: [lon, lat] } }
            })
          ;(m.getSource('ready') as maplibregl.GeoJSONSource).setData({ type: 'FeatureCollection', features: feats })
          fitWorld()
        })
    })

    const click = (e: maplibregl.MapMouseEvent) => {
      const hit = m.queryRenderedFeatures(e.point, { layers: ['country-fill'] })[0]
      if (hit) {
        handlers.current.onSelect(String(hit.properties?.iso))
        return
      }
      handlers.current.onPoint(e.lngLat.lng, e.lngLat.lat)
    }
    m.on('click', click)

    // a tooltip belongs to a pointer, not to a finger: on touch a tap opens the country instead
    const fine = typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches
    if (fine) {
      m.on('mousemove', 'country-fill', (e) => {
        m.getCanvas().style.cursor = 'pointer'
        const f = e.features?.[0]
        if (!f) return
        popup.current?.setLngLat(e.lngLat).setHTML(`<span dir="auto">${handlers.current.tipFor(String(f.properties?.iso))}</span>`).addTo(m)
      })
      m.on('mouseleave', 'country-fill', () => {
        m.getCanvas().style.cursor = ''
        popup.current?.remove()
      })
    }

    const ro = new ResizeObserver(() => {
      m.resize()
      fitWorld()
    })
    ro.observe(box.current)
    return () => {
      ro.disconnect()
      popup.current?.remove()
      m.remove()
      map.current = null
    }
    // the map is created once; everything that changes is handled below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const m = map.current
    if (!m) return
    const apply = () => {
      if (!m.getLayer('country-fill')) return
      m.setPaintProperty('country-fill', 'fill-color', ['get', `c_${mode}`])
    }
    if (m.loaded()) apply()
    else m.once('load', apply)
  }, [mode])

  useEffect(() => {
    const m = map.current
    if (!m) return
    const apply = () => {
      if (!m.getLayer('country-selected')) return
      m.setFilter('country-selected', ['==', ['get', 'iso'], selectedIso ?? ''])
    }
    if (m.loaded()) apply()
    else m.once('load', apply)
  }, [selectedIso])

  return <div ref={box} className="midex-map h-[62vh] min-h-[320px] w-full sm:h-[520px]" aria-label={ar ? 'خريطة تفاعلية' : 'Interactive map'} />
}
