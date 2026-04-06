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

// Multiple tile sources as fallback
const TILE_SOURCES = [
  'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  'https://a.tile.openstreetmap.org/{z}/{x}/{y}.png',
  'https://b.tile.openstreetmap.org/{z}/{x}/{y}.png',
]

export default function MapPage() {
  const mapContainer = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const drawRef = useRef<MapboxDraw | null>(null)
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle')
  const [modal, setModal] = useState<SaveModalState>({ open: false, geojson: null, surface_ha: 0 })
  const [nom, setNom] = useState('')
  const [culture, setCulture] = useState('')
  const [drawMode, setDrawMode] = useState(false)
  const [saved, setSaved] = useState(false)
  const [satellite, setSatellite] = useState(false)
  const [mapLoaded, setMapLoaded] = useState(false)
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
      if (!currentMap || !currentMap.isStyleLoaded()) {
        setStatus('idle')
        return
      }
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
    let draw: MapboxDraw | undefined

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Backspace' || e.key === 'Delete') {
        // Double guard: ref check and ensure tool is still active
        if (drawRef.current && mapRef.current) {
          try {
            drawRef.current.trash()
          } catch (err) {
            console.warn('Draw trash failed', err)
          }
        }
      }
    }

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

      // Store in ref to allow cleanup even if initMap finishes late
      mapRef.current = map

      draw = new MapboxDraw({
        displayControlsDefault: false,
        controls: { polygon: true, trash: true },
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

        // Show saved parcelles from IndexedDB in blue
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

        // IGN RPG parcelles (green)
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

        const handleRPGClick = (e: { point?: { x: number, y: number } }) => {
          if (!map || !e.point) return
          // Skip if draw tool is in an active drawing mode
          const currentMode = drawRef.current?.getMode()
          if (currentMode && currentMode !== 'simple_select' && currentMode !== 'direct_select') return

          const features = map.queryRenderedFeatures([e.point.x, e.point.y], { layers: ['rpg-fill'] })
          const feature = features?.[0]
          if (!feature) return

          const props = feature.properties as { SURF_PARC?: string }
          let surface = props.SURF_PARC ? parseFloat(props.SURF_PARC) / 10000 : 0
          
          if (surface === 0 && feature.geometry) {
            surface = computeArea(feature.geometry as Geometry)
          }

          setModal({ open: true, geojson: feature.geometry as Geometry, surface_ha: Math.round(surface * 100) / 100 })
        }

        map?.on('click', handleRPGClick)
        map?.on('touchstart', handleRPGClick)

        map?.on('mouseenter', 'rpg-fill', () => {
          const canvas = map?.getCanvas()
          if (canvas) canvas.style.cursor = 'pointer'
        })
        map?.on('mouseleave', 'rpg-fill', () => {
          const canvas = map?.getCanvas()
          if (canvas) canvas.style.cursor = ''
        })

        // Load saved parcelles
        if (map) loadSavedParcelles(map)

        // Load initial RPG data if we start zoomed in
        if (map && map.getZoom() >= 13) fetchRPG(map)

        // Only start listening for moveend AFTER sources are registered
        map?.on('moveend', () => {
          if (map && map.getZoom() >= 13 && map.isStyleLoaded()) fetchRPG(map)
        })
      })


      const updateArea = (e: { features?: Array<{ geometry: Geometry }> }) => {
        const feature = e.features?.[0]
        if (!feature) return
        const area = computeArea(feature.geometry)
        setModal(prev => ({ ...prev, geojson: feature.geometry, surface_ha: Math.round(area * 100) / 100 }))
      }

      map.on('draw.create', (e) => {
        const feature = (e as unknown as { features: Array<{ id: string, geometry: Geometry }> }).features?.[0]
        if (!feature) return
        const area = computeArea(feature.geometry)
        setModal({ open: true, geojson: feature.geometry, surface_ha: Math.round(area * 100) / 100 })
        
        // Use timeout to ensure the drawing tool has finished its internal 'create' state 
        // before we force it into 'direct_select'. This prevents rendering glitches.
        setTimeout(() => {
          if (drawRef.current) {
            drawRef.current.changeMode('direct_select', { featureId: feature.id })
          }
        }, 50)
        setDrawMode(false)
      })

      map.on('draw.update', updateArea)

      map.on('draw.selectionchange', (e) => {
        const feature = e.features?.[0]
        if (feature && feature.geometry) {
          const area = computeArea(feature.geometry)
          setModal({ open: true, geojson: feature.geometry, surface_ha: Math.round(area * 100) / 100 })
        }
      })

      window.addEventListener('keydown', handleKey)
    }

    initMap()
    return () => { 
      window.removeEventListener('keydown', handleKey)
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
    // Refresh blue parcelles on map
    if (mapRef.current) loadSavedParcelles(mapRef.current)
    if (drawRef.current) drawRef.current.deleteAll()
    setSaved(true)
    setTimeout(() => setSaved(false), 2500)
    setModal({ open: false, geojson: null, surface_ha: 0 })
    setNom('')
    setCulture('')
  }

  function toggleDraw() {
    if (!drawRef.current) return
    if (!drawMode) {
      // Clear previous unsaved drawings and start fresh
      drawRef.current.deleteAll()
      setModal({ open: false, geojson: null, surface_ha: 0 })
      drawRef.current.changeMode('draw_polygon')
      setDrawMode(true)
    } else {
      drawRef.current.changeMode('simple_select')
      setDrawMode(false)
    }
  }

  return (
    <div className="relative w-full h-[calc(100vh-56px)]">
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
        className="absolute bottom-32 right-4 bg-white px-3 py-1.5 rounded-lg shadow text-xs font-medium text-gray-700 z-10"
      >
        🌾 IGN parcelles
      </button>

      {status === 'loading' && (
        <div className="absolute top-14 left-4 bg-white px-3 py-1 rounded shadow text-xs text-gray-600 z-10">
          Chargement RPG...
        </div>
      )}
      {status === 'error' && (
        <div className="absolute top-14 left-4 bg-red-100 px-3 py-1 rounded shadow text-xs text-red-600 z-10">
          IGN hors-ligne
        </div>
      )}

      <div className="absolute bottom-20 left-4 flex gap-2 z-10">
        <button
          onClick={toggleDraw}
          className={`px-4 py-2 rounded-lg shadow text-sm font-medium ${
            drawMode ? 'bg-orange-500 text-white' : 'bg-white text-gray-700'
          }`}
        >
          {drawMode ? '✏️ Terminer' : '✏️ Dessiner parcelle'}
        </button>

        {drawMode && (
          <>
            <button
              onClick={() => drawRef.current?.trash()}
              className="bg-white text-gray-700 px-4 py-2 rounded-lg shadow text-sm font-medium border border-gray-100 hover:bg-gray-50"
            >
              ↩️ Annuler point
            </button>
            <button
              onClick={() => {
                drawRef.current?.deleteAll()
                drawRef.current?.changeMode('simple_select')
                setDrawMode(false)
              }}
              className="bg-white text-red-600 px-4 py-2 rounded-lg shadow text-sm font-medium border border-red-100 hover:bg-red-50"
            >
              Tout effacer
            </button>
          </>
        )}
      </div>

      <div className="absolute bottom-10 left-4 text-xs text-white bg-black/50 px-2 py-1 rounded z-10">
        Zoom 13+ pour parcelles RPG
      </div>

      {saved && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-green-600 text-white px-4 py-2 rounded-lg shadow z-20 text-sm">
          ✅ Parcelle enregistree
        </div>
      )}

      {modal.open && (
        <div className="absolute top-4 left-4 right-4 md:left-auto md:right-4 md:w-80 bg-white rounded-xl shadow-2xl p-6 z-20 border border-gray-100 transition-all duration-300">
          <div className="w-full">
            <h2 className="text-lg font-semibold mb-1 text-gray-900">Enregistrer la parcelle</h2>
            <p className="text-sm text-gray-500 mb-4">Surface : ~{modal.surface_ha} ha</p>
            <label className="block text-sm font-medium text-gray-700 mb-1">Nom</label>
            <input
              className="w-full border rounded-lg px-3 py-2 mb-3 text-sm text-gray-900 bg-white placeholder:text-gray-400"
              placeholder="Ex: Parcelle Nord"
              value={nom}
              onChange={e => setNom(e.target.value)}
            />
            <label className="block text-sm font-medium text-gray-700 mb-1">Culture</label>
            <select
              className="w-full border rounded-lg px-3 py-2 mb-4 text-sm text-gray-900 bg-white"
              value={culture}
              onChange={e => setCulture(e.target.value)}
            >
              <option value="">-- Selectionner --</option>
              <option value="ble tendre">Ble tendre</option>
              <option value="mais">Mais</option>
              <option value="colza">Colza</option>
              <option value="orge">Orge</option>
              <option value="tournesol">Tournesol</option>
              <option value="prairie">Prairie</option>
              <option value="autre">Autre</option>
            </select>
            <div className="flex gap-3">
              <button
                onClick={() => {
                  setModal({ open: false, geojson: null, surface_ha: 0 })
                  drawRef.current?.deleteAll()
                  setDrawMode(false)
                }}
                className="flex-1 border rounded-lg py-2 text-sm text-gray-600 hover:bg-gray-50 transition-colors"
              >
                Annuler
              </button>
              <button
                onClick={handleSave}
                disabled={!nom || !culture}
                className="flex-1 bg-green-600 text-white rounded-lg py-2 text-sm font-medium disabled:opacity-50 hover:bg-green-700 transition-colors"
              >
                Enregistrer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}