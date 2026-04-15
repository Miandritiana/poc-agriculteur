'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { db } from '@/lib/db'
import { v4 as uuidv4 } from 'uuid'
import type { Map as MapLibreMap, IControl } from 'maplibre-gl'
import type MapboxDraw from '@mapbox/mapbox-gl-draw'
import type { FeatureCollection, Geometry } from 'geojson'

interface SaveModalState {
  open: boolean
  geojson: object | null
  surface_ha: number
}

const EXPLOITATION_ID = 'poc-exploit'
const USER_ID = 'default-user'

const TILE_SOURCES = [
  'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  'https://a.tile.openstreetmap.org/{z}/{x}/{y}.png',
  'https://b.tile.openstreetmap.org/{z}/{x}/{y}.png',
]

type Phase = 'idle' | 'drawing' | 'editing'

export default function MapPage() {
  const mapContainer = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const drawRef = useRef<MapboxDraw | null>(null)

  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle')
  const [modal, setModal] = useState<SaveModalState>({ open: false, geojson: null, surface_ha: 0 })
  const [nom, setNom] = useState('')
  const [culture, setCulture] = useState('')
  const [phase, setPhase] = useState<Phase>('idle')
  const [drawPointCount, setDrawPointCount] = useState(0)
  const [saved, setSaved] = useState(false)
  const [satellite, setSatellite] = useState(false)
  const [mapLoaded, setMapLoaded] = useState(false)

  // Refs to keep event handlers in sync without stale closures
  const drawPointCountRef = useRef(0)
  const phaseRef = useRef<Phase>('idle')

  const setPhaseSync = (p: Phase) => {
    phaseRef.current = p
    setPhase(p)
  }

  const loadSavedParcelles = useCallback(async (map: MapLibreMap) => {
    const parcelles = await db.parcelles.toArray()
    const features = parcelles
      .filter(p => p.geojson)
      .map(p => ({ type: 'Feature', geometry: p.geojson as Geometry, properties: { nom: p.nom } }))
    const src = map.getSource('saved-parcelles') as unknown as { setData: (data: FeatureCollection) => void }
    src?.setData({ type: 'FeatureCollection', features } as FeatureCollection)
  }, [])

  const fetchRPG = useCallback(async (map: MapLibreMap) => {
    setStatus('loading')
    try {
      const bounds = map.getBounds()
      const bbox = `${bounds.getWest()},${bounds.getSouth()},${bounds.getEast()},${bounds.getNorth()}`
      const res = await fetch(`/api/wfs?bbox=${encodeURIComponent(bbox)}`)
      if (!res.ok) throw new Error(`WFS ${res.status}`)
      const geojson = await res.json()
      const currentMap = mapRef.current
      if (!currentMap || !currentMap.isStyleLoaded()) { setStatus('idle'); return }
      const src = currentMap.getSource('rpg-parcels') as unknown as { setData: (data: FeatureCollection) => void }
      src?.setData(geojson)
      setStatus('idle')
    } catch (e) {
      console.error('WFS error', e)
      setStatus('error')
    }
  }, [])

  const computeArea = useCallback((geometry: Geometry): number => {
    if (geometry.type !== 'Polygon') return 0
    const coords = (geometry as unknown as { coordinates: number[][][] }).coordinates[0]
    let area = 0
    const R = 6371000
    for (let i = 0; i < coords.length - 1; i++) {
      const [lon1, lat1] = coords[i]
      const [lon2, lat2] = coords[i + 1]
      area += (lon2 - lon1) * (Math.PI / 180) * (2 + Math.sin(lat1 * Math.PI / 180) + Math.sin(lat2 * Math.PI / 180))
    }
    return Math.abs(area * R * R) / 2 / 10000
  }, [])

  useEffect(() => {
    let map: MapLibreMap | undefined

    async function initMap() {
      const maplibregl = (await import('maplibre-gl')).default
      const MapboxDraw = (await import('@mapbox/mapbox-gl-draw')).default
      const { DRAW_STYLES } = await import('@/lib/draw-styles')

      if (!mapContainer.current || mapRef.current) return

      map = new maplibregl.Map({
        container: mapContainer.current,
        style: {
          version: 8,
          sources: {
            osm: {
              type: 'raster',
              tiles: TILE_SOURCES,
              tileSize: 256,
              attribution: '© OpenStreetMap',
              maxzoom: 19,
            },
            'ign-satellite': {
              type: 'raster',
              tiles: [
                'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0' +
                '&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&FORMAT=image/jpeg' +
                '&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}',
              ],
              tileSize: 256,
              attribution: '© IGN France',
              maxzoom: 19,
            },
          },
          layers: [
            { id: 'osm-layer', type: 'raster', source: 'osm', minzoom: 0, maxzoom: 22 },
            {
              id: 'ign-satellite-layer',
              type: 'raster',
              source: 'ign-satellite',
              layout: { visibility: 'none' },
              minzoom: 0,
              maxzoom: 22,
            },
          ],
        },
        center: [2.3488, 46.8534],
        zoom: 13,
        maxZoom: 20,
        clickTolerance: 15,
      })

      mapRef.current = map

      const draw = new MapboxDraw({
        displayControlsDefault: false,
        controls: {},
        defaultMode: 'simple_select',
        styles: DRAW_STYLES,
      })
      map.addControl(draw as unknown as IControl)
      drawRef.current = draw

      map.addControl(
        new maplibregl.GeolocateControl({
          positionOptions: { enableHighAccuracy: true },
          trackUserLocation: true,
        }),
        'top-right'
      )
      map.addControl(new maplibregl.NavigationControl(), 'top-right')

      map.on('load', () => {
        setMapLoaded(true)

        map?.addSource('saved-parcelles', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
        })
        map?.addLayer({
          id: 'saved-fill',
          type: 'fill',
          source: 'saved-parcelles',
          paint: { 'fill-color': '#3b82f6', 'fill-opacity': 0.4 },
        })
        map?.addLayer({
          id: 'saved-outline',
          type: 'line',
          source: 'saved-parcelles',
          paint: { 'line-color': '#1d4ed8', 'line-width': 2 },
        })

        map?.addSource('rpg-parcels', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
        })
        map?.addLayer({
          id: 'rpg-fill',
          type: 'fill',
          source: 'rpg-parcels',
          paint: { 'fill-color': '#16a34a', 'fill-opacity': 0.3 },
        })
        map?.addLayer({
          id: 'rpg-outline',
          type: 'line',
          source: 'rpg-parcels',
          paint: { 'line-color': '#15803d', 'line-width': 2 },
        })

        // Track clicks to count polygon points during drawing
        map?.on('click', (e) => {
          if (!map || !e.point) return
          const mode = drawRef.current?.getMode()

          if (mode === 'draw_polygon') {
            const count = drawPointCountRef.current + 1
            drawPointCountRef.current = count
            setDrawPointCount(count)
            return
          }

          // RPG parcel click — only in neutral modes
          if (mode !== 'simple_select' && mode !== 'direct_select') return
          if (phaseRef.current === 'drawing') return

          const features = map.queryRenderedFeatures([e.point.x, e.point.y], { layers: ['rpg-fill'] })
          const feature = features?.[0]
          if (!feature) return

          const props = feature.properties as { SURF_PARC?: string }
          let surface = props.SURF_PARC ? parseFloat(props.SURF_PARC) / 10000 : 0
          if (surface === 0 && feature.geometry) surface = computeArea(feature.geometry as Geometry)
          setModal({ open: true, geojson: feature.geometry as Geometry, surface_ha: Math.round(surface * 100) / 100 })
        })

        map?.on('touchstart', (e) => {
          if (!map || !e.point) return
          const mode = drawRef.current?.getMode()
          if (mode !== 'simple_select' && mode !== 'direct_select') return
          if (phaseRef.current === 'drawing') return

          const features = map.queryRenderedFeatures([e.point.x, e.point.y], { layers: ['rpg-fill'] })
          const feature = features?.[0]
          if (!feature) return

          const props = feature.properties as { SURF_PARC?: string }
          let surface = props.SURF_PARC ? parseFloat(props.SURF_PARC) / 10000 : 0
          if (surface === 0 && feature.geometry) surface = computeArea(feature.geometry as Geometry)
          setModal({ open: true, geojson: feature.geometry as Geometry, surface_ha: Math.round(surface * 100) / 100 })
        })

        map?.on('mouseenter', 'rpg-fill', () => {
          const canvas = map?.getCanvas()
          if (canvas && drawRef.current?.getMode() === 'simple_select') canvas.style.cursor = 'pointer'
        })
        map?.on('mouseleave', 'rpg-fill', () => {
          const canvas = map?.getCanvas()
          if (canvas) canvas.style.cursor = ''
        })

        if (map) loadSavedParcelles(map)
        if (map && map.getZoom() >= 13) fetchRPG(map)
        map?.on('moveend', () => {
          if (map && map.getZoom() >= 13 && map.isStyleLoaded()) fetchRPG(map)
        })
      })

      // Polygon completed (double-click or our finishDrawing button)
      map.on('draw.create', (e) => {
        const feature = (e as unknown as { features: Array<{ id: string; geometry: Geometry }> }).features?.[0]
        if (!feature) return

        drawPointCountRef.current = 0
        setDrawPointCount(0)

        const area = computeArea(feature.geometry)
        setModal({ open: true, geojson: feature.geometry, surface_ha: Math.round(area * 100) / 100 })
        setPhaseSync('editing')

        // Switch to direct_select so user can drag vertices and click midpoints
        setTimeout(() => {
          if (drawRef.current) {
            drawRef.current.changeMode('direct_select', { featureId: feature.id })
          }
        }, 50)
      })

      // Live area update as user drags vertices
      map.on('draw.update', (e) => {
        const feature = e.features?.[0]
        if (!feature) return
        const area = computeArea(feature.geometry)
        setModal(prev => ({ ...prev, geojson: feature.geometry, surface_ha: Math.round(area * 100) / 100 }))
      })

      map.on('draw.selectionchange', (e) => {
        const feature = e.features?.[0]
        if (feature?.geometry) {
          const area = computeArea(feature.geometry)
          setModal(prev => ({ ...prev, open: true, geojson: feature.geometry, surface_ha: Math.round(area * 100) / 100 }))
        }
      })

      // Sync state if user presses Escape to cancel drawing
      map.on('draw.modechange', (e: { mode: string }) => {
        if (e.mode === 'simple_select' && phaseRef.current === 'drawing') {
          // Escape was pressed during drawing — reset
          drawPointCountRef.current = 0
          setDrawPointCount(0)
          setPhaseSync('idle')
        }
      })
    }

    initMap()
    return () => {
      if (mapRef.current) {
        mapRef.current.remove()
        mapRef.current = null
      }
    }
  }, [computeArea, fetchRPG, loadSavedParcelles])

  useEffect(() => {
    const m = mapRef.current
    if (!m || !mapLoaded) return
    try {
      m.setLayoutProperty('osm-layer', 'visibility', satellite ? 'none' : 'visible')
      m.setLayoutProperty('ign-satellite-layer', 'visibility', satellite ? 'visible' : 'none')
    } catch { /* style not ready */ }
  }, [satellite, mapLoaded])

  async function handleSave() {
    if (!nom || !culture || !modal.geojson) return
    await db.parcelles.add({
      id: uuidv4(),
      exploitation_id: EXPLOITATION_ID,
      user_id: USER_ID,
      nom,
      culture,
      surface_ha: modal.surface_ha,
      geojson: modal.geojson,
      created_at: new Date().toISOString(),
      synced: false,
    })
    if (mapRef.current) loadSavedParcelles(mapRef.current)
    if (drawRef.current) drawRef.current.deleteAll()
    setSaved(true)
    setTimeout(() => setSaved(false), 2500)
    setModal({ open: false, geojson: null, surface_ha: 0 })
    setNom('')
    setCulture('')
    setPhaseSync('idle')
  }

  function startDrawing() {
    if (!drawRef.current) return
    drawRef.current.deleteAll()
    setModal({ open: false, geojson: null, surface_ha: 0 })
    setNom('')
    setCulture('')
    drawPointCountRef.current = 0
    setDrawPointCount(0)
    setPhaseSync('drawing')
    drawRef.current.changeMode('draw_polygon')
  }

  function finishDrawing() {
    if (!drawRef.current || drawPointCountRef.current < 3) return
    // Calling changeMode('simple_select') while in draw_polygon with a valid polygon
    // triggers MapboxDraw's onStop → fires draw.create automatically
    drawRef.current.changeMode('simple_select')
  }

  function undoLastPoint() {
    if (!drawRef.current || drawRef.current.getMode() !== 'draw_polygon') return
    if (drawPointCountRef.current === 0) return
    // In draw_polygon mode, trash() removes the last placed vertex
    drawRef.current.trash()
    const count = drawPointCountRef.current - 1
    drawPointCountRef.current = count
    setDrawPointCount(count)
  }

  function cancelAll() {
    if (!drawRef.current) return
    drawRef.current.deleteAll()
    try { drawRef.current.changeMode('simple_select') } catch { /* ignore */ }
    drawPointCountRef.current = 0
    setDrawPointCount(0)
    setPhaseSync('idle')
    setModal({ open: false, geojson: null, surface_ha: 0 })
    setNom('')
    setCulture('')
  }

  return (
    <div className="relative w-full h-[calc(100vh-112px)] md:h-[calc(100vh-56px)]">
      <div ref={mapContainer} className="w-full h-full" />

      {/* Layer toggle */}
      <button
        onClick={() => setSatellite(s => !s)}
        className="absolute top-4 left-4 bg-white px-3 py-1.5 rounded-lg shadow text-xs font-medium text-gray-700 z-10"
      >
        {satellite ? '🗺️ OSM' : '🛰️ Satellite'}
      </button>

      {/* IGN RPG button */}
      <button
        onClick={() => mapRef.current && fetchRPG(mapRef.current)}
        className="absolute top-4 left-28 bg-white px-3 py-1.5 rounded-lg shadow text-xs font-medium text-gray-700 z-10"
      >
        🌾 IGN parcelles
      </button>

      {status === 'loading' && (
        <div className="absolute top-14 left-4 bg-white px-3 py-1 rounded shadow text-xs text-gray-600 z-10">
          Chargement RPG…
        </div>
      )}
      {status === 'error' && (
        <div className="absolute top-14 left-4 bg-red-100 px-3 py-1 rounded shadow text-xs text-red-600 z-10">
          IGN hors-ligne
        </div>
      )}

      {/* Instruction banner — drawing */}
      {phase === 'drawing' && (
        <div className="absolute top-2 left-1/2 -translate-x-1/2 bg-black/75 text-white px-3 py-1.5 rounded-full text-xs z-10 whitespace-nowrap pointer-events-none">
          {drawPointCount === 0 && 'Touchez pour poser le 1er point'}
          {drawPointCount === 1 && '1 point — continuez'}
          {drawPointCount === 2 && '2 points — encore un minimum'}
          {drawPointCount >= 3 && `${drawPointCount} points — Terminer ou continuer`}
        </div>
      )}

      {/* Instruction banner — editing */}
      {phase === 'editing' && (
        <div className="absolute top-2 left-1/2 -translate-x-1/2 bg-black/75 text-white px-3 py-1.5 rounded-full text-xs z-10 whitespace-nowrap pointer-events-none">
          Glissez les sommets · Points médians = ajouter
        </div>
      )}

      {/* Bottom action bar — sits just above the map bottom edge (mobile nav already excluded from map height) */}
      <div className="absolute bottom-3 left-0 right-0 px-4 z-10 flex justify-center">
        {phase === 'idle' && (
          <button
            onClick={startDrawing}
            className="bg-green-600 text-white px-6 py-3 mb-5 rounded-xl shadow-lg text-sm font-semibold active:scale-95 transition-transform"
          >
            ✏️ Dessiner une parcelle
          </button>
        )}

        {phase === 'drawing' && (
          <div className="flex gap-2 flex-wrap justify-center">
            <button
              onClick={cancelAll}
              className="bg-white text-red-600 border border-red-200 px-4 py-3 rounded-xl shadow text-sm font-medium active:scale-95 transition-transform"
            >
              ✕ Annuler
            </button>
            {drawPointCount > 0 && (
              <button
                onClick={undoLastPoint}
                className="bg-white text-gray-700 border border-gray-200 px-4 py-3 rounded-xl shadow text-sm font-medium active:scale-95 transition-transform"
              >
                ↩ Défaire
              </button>
            )}
            <button
              onClick={finishDrawing}
              disabled={drawPointCount < 3}
              className="bg-orange-500 disabled:bg-gray-300 disabled:text-gray-500 text-white px-6 py-3 rounded-xl shadow-lg text-sm font-semibold active:scale-95 transition-transform"
            >
              ✓ Terminer{drawPointCount >= 3 ? ` (${drawPointCount} pts)` : ''}
            </button>
          </div>
        )}

        {phase === 'editing' && (
          <div className="flex gap-2">
            <button
              onClick={cancelAll}
              className="bg-white text-gray-600 border border-gray-200 px-4 py-3 rounded-xl shadow text-sm font-medium active:scale-95 transition-transform"
            >
              ✕ Annuler
            </button>
            <button
              onClick={startDrawing}
              className="bg-white text-gray-700 border border-gray-200 px-4 py-3 rounded-xl shadow text-sm font-medium active:scale-95 transition-transform"
            >
              ↩ Recommencer
            </button>
          </div>
        )}
      </div>

      {/* Zoom hint — above the action bar */}
      <div className="absolute bottom-16 left-4 text-xs text-white bg-black/50 px-2 py-1 rounded z-10 pointer-events-none">
        Zoom 13+ pour parcelles RPG
      </div>

      {/* Save success toast */}
      {saved && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-green-600 text-white px-4 py-2 rounded-lg shadow z-20 text-sm pointer-events-none">
          ✅ Parcelle enregistrée
        </div>
      )}

      {/* Save panel — top of map on mobile (below banners), right panel on desktop */}
      {modal.open && (
        <div className="absolute top-[6.5rem] md:top-14 left-4 right-4 md:left-auto md:right-4 md:w-80 bg-white rounded-xl shadow-2xl p-4 md:p-5 z-20 border border-gray-100">
          <div className="flex items-center justify-between mb-1">
            <div>
              <h2 className="text-sm font-semibold text-gray-900">Enregistrer la parcelle</h2>
              <p className="text-xs text-gray-500">
                ~<span className="font-medium text-gray-700">{modal.surface_ha} ha</span>
                {phase === 'editing' && <span className="text-orange-500 ml-1">· ajustez si besoin</span>}
              </p>
            </div>
            <button
              onClick={cancelAll}
              className="text-gray-400 hover:text-gray-600 text-xl leading-none ml-2 p-1"
              aria-label="Fermer"
            >
              ×
            </button>
          </div>

          <div className="mt-2 space-y-2">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-0.5">Nom</label>
              <input
                className="w-full border rounded-lg px-3 py-1.5 text-sm text-gray-900 bg-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-green-500"
                placeholder="Ex : Parcelle Nord"
                value={nom}
                onChange={e => setNom(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-0.5">Culture</label>
              <select
                className="w-full border rounded-lg px-3 py-1.5 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-green-500"
                value={culture}
                onChange={e => setCulture(e.target.value)}
              >
                <option value="">— Sélectionner —</option>
                <option value="ble tendre">Blé tendre</option>
                <option value="mais">Maïs</option>
                <option value="colza">Colza</option>
                <option value="orge">Orge</option>
                <option value="tournesol">Tournesol</option>
                <option value="prairie">Prairie</option>
                <option value="autre">Autre</option>
              </select>
            </div>
          </div>

          <div className="flex gap-2 mt-3">
            <button
              onClick={cancelAll}
              className="flex-1 border rounded-lg py-1.5 text-sm text-gray-600 hover:bg-gray-50 transition-colors"
            >
              Annuler
            </button>
            <button
              onClick={handleSave}
              disabled={!nom || !culture}
              className="flex-1 bg-green-600 text-white rounded-lg py-1.5 text-sm font-medium disabled:opacity-40 hover:bg-green-700 transition-colors"
            >
              Enregistrer
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
