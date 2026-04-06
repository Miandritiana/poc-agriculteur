'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { area, polygon as turfPolygon } from '@turf/turf'
import { Pencil, X, Check, RotateCcw } from 'lucide-react'
import { db } from '@/lib/db'
import { v4 as uuidv4 } from 'uuid'

// IGN crop code → human-readable label
const CULTURE_LABELS: Record<string, string> = {
  BTH: 'Blé tendre', BTD: 'Blé dur', MIS: 'Maïs grain',
  MIE: 'Maïs ensilage', TRN: 'Tournesol', CZH: 'Colza',
  ORH: 'Orge hiver', ORE: 'Orge été', SOJ: 'Soja',
  PPT: 'Prairie temporaire', PPH: 'Prairie permanente',
  LUZ: 'Luzerne', FEV: 'Féverole', POI: 'Pois',
  BDP: 'Betterave', PTG: 'Pomme de terre', VRN: 'Vigne',
}

interface SelectedParcel {
  nom: string
  culture: string
  surface_ha: number
  geojson: object
}

export default function Map() {
  const mapContainer = useRef<HTMLDivElement>(null)
  const map = useRef<maplibregl.Map | null>(null)

  // Refs for use inside MapLibre event handlers (avoid stale closures)
  const drawModeRef = useRef(false)
  const drawPointsRef = useRef<[number, number][]>([])
  const selectedIdRef = useRef<number | string | null>(null)

  const [mapLoaded, setMapLoaded] = useState(false)
  const [selected, setSelected] = useState<SelectedParcel | null>(null)
  const [editNom, setEditNom] = useState('')
  const [editCulture, setEditCulture] = useState('')
  const [drawMode, setDrawMode] = useState(false)
  const [drawPoints, setDrawPoints] = useState<[number, number][]>([])
  const [saveSuccess, setSaveSuccess] = useState(false)

  // Live-query saved parcelles → updates map layer in real time
  const savedParcelles = useLiveQuery(() => db.parcelles.toArray(), [])

  // Update "saved" layer whenever Dexie parcelles change
  useEffect(() => {
    if (!mapLoaded || !map.current || !savedParcelles) return
    const src = map.current.getSource('saved-parcelles') as maplibregl.GeoJSONSource
    if (!src) return

    const features = savedParcelles
      .filter(p => p.geojson)
      .map(p => ({
        type: 'Feature' as const,
        geometry: p.geojson as GeoJSON.Geometry,
        properties: { nom: p.nom, culture: p.culture, id: String(p.id) },
      }))

    src.setData({ type: 'FeatureCollection', features })
  }, [savedParcelles, mapLoaded])

  const updateDrawingSource = useCallback((points: [number, number][]) => {
    if (!map.current) return
    const src = map.current.getSource('drawing') as maplibregl.GeoJSONSource
    if (!src) return

    const features: GeoJSON.Feature[] = []

    if (points.length >= 3) {
      features.push({
        type: 'Feature',
        geometry: { type: 'Polygon', coordinates: [[...points, points[0]]] },
        properties: {},
      })
    }
    if (points.length >= 2) {
      features.push({
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: points },
        properties: {},
      })
    }
    points.forEach(pt => {
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: pt },
        properties: {},
      })
    })

    src.setData({ type: 'FeatureCollection', features })
  }, [])

  const addParcellesLayers = useCallback((data: GeoJSON.FeatureCollection) => {
    if (!map.current) return

    if (map.current.getSource('parcelles')) {
      ;(map.current.getSource('parcelles') as maplibregl.GeoJSONSource).setData(data)
      return
    }

    map.current.addSource('parcelles', { type: 'geojson', data, generateId: true })

    map.current.addLayer({
      id: 'parcelles-fill',
      type: 'fill',
      source: 'parcelles',
      paint: {
        'fill-color': [
          'case', ['boolean', ['feature-state', 'selected'], false],
          '#86efac', // highlighted
          '#2d5a27', // normal
        ],
        'fill-opacity': 0.55,
      },
    })

    map.current.addLayer({
      id: 'parcelles-outline',
      type: 'line',
      source: 'parcelles',
      paint: { 'line-color': '#4ade80', 'line-width': 2 },
    })

    map.current.on('click', 'parcelles-fill', e => {
      if (drawModeRef.current) return
      const feature = e.features?.[0]
      if (!feature) return

      // Clear previous highlight
      if (selectedIdRef.current !== null) {
        map.current!.setFeatureState(
          { source: 'parcelles', id: selectedIdRef.current },
          { selected: false }
        )
      }
      map.current!.setFeatureState(
        { source: 'parcelles', id: feature.id! },
        { selected: true }
      )
      selectedIdRef.current = feature.id as number

      const cultureCode = (feature.properties?.code_cultu || '') as string
      const cultureName = CULTURE_LABELS[cultureCode] || cultureCode
      const nom = (feature.properties?.nom_ilot || '') as string
      const surface = (feature.properties?.surf_parc || 0) as number

      setSelected({ nom, culture: cultureName, surface_ha: surface, geojson: feature.geometry })
      setEditNom(nom)
      setEditCulture(cultureName)
      setSaveSuccess(false)
    })

    map.current.on('mouseenter', 'parcelles-fill', () => {
      if (!drawModeRef.current) map.current!.getCanvas().style.cursor = 'pointer'
    })
    map.current.on('mouseleave', 'parcelles-fill', () => {
      if (!drawModeRef.current) map.current!.getCanvas().style.cursor = ''
    })
  }, [])

  const loadParcelles = useCallback(async (lat: number, lng: number) => {
    const cacheKey = `${Math.round(lat * 10) / 10}_${Math.round(lng * 10) / 10}`
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let data: any = null

    if (navigator.onLine) {
      try {
        // Use bbox around user position (~2km square) and go through the Next.js
        // /api/wfs proxy — it handles layer-name fallbacks and avoids browser CORS issues.
        const delta = 0.018 // ~2 km in degrees
        const bbox = `${lng - delta},${lat - delta},${lng + delta},${lat + delta}`
        const res = await fetch(`/api/wfs?bbox=${encodeURIComponent(bbox)}`)
        data = await res.json()

        // Cache for offline use
        await db.parcelles_cache.put({
          cache_key: cacheKey,
          lat,
          lng,
          geojson: data,
          cached_at: new Date().toISOString(),
        })
      } catch {
        // Network failed — fall back to cache
        const cached = await db.parcelles_cache.get(cacheKey)
        if (cached) data = cached.geojson
      }
    } else {
      // Offline — load from cache
      const cached = await db.parcelles_cache.get(cacheKey)
      if (cached) data = cached.geojson
    }

    if (data?.features?.length) addParcellesLayers(data)
  }, [addParcellesLayers])

  useEffect(() => {
    if (map.current || !mapContainer.current) return

    // `active` prevents the geolocation callback from firing after cleanup
    // (React StrictMode double-invokes effects — without this flag the load
    //  handler runs twice on the same map and tries to addSource a second time)
    let active = true

    const initMap = (center: [number, number], lat: number, lng: number) => {
      if (!active) return

      map.current = new maplibregl.Map({
        container: mapContainer.current!,
        style: 'https://demotiles.maplibre.org/style.json',
        center,
        zoom: 14,
      })

      map.current.addControl(new maplibregl.NavigationControl(), 'top-right')

      map.current.on('load', () => {
        if (!active || !map.current) return

        // ── Saved parcelles layer (blue) ──────────────────────────────
        if (!map.current.getSource('saved-parcelles')) {
          map.current.addSource('saved-parcelles', {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
          })
        }
        if (!map.current.getLayer('saved-fill')) {
          map.current.addLayer({
            id: 'saved-fill',
            type: 'fill',
            source: 'saved-parcelles',
            paint: { 'fill-color': '#1d4ed8', 'fill-opacity': 0.5 },
          })
        }
        if (!map.current.getLayer('saved-outline')) {
          map.current.addLayer({
            id: 'saved-outline',
            type: 'line',
            source: 'saved-parcelles',
            paint: { 'line-color': '#60a5fa', 'line-width': 2 },
          })
        }

        // ── Drawing layer (amber) ─────────────────────────────────────
        if (!map.current.getSource('drawing')) {
          map.current.addSource('drawing', {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
          })
        }
        if (!map.current.getLayer('drawing-fill')) {
          map.current.addLayer({
            id: 'drawing-fill',
            type: 'fill',
            source: 'drawing',
            filter: ['==', '$type', 'Polygon'],
            paint: { 'fill-color': '#f59e0b', 'fill-opacity': 0.25 },
          })
        }
        if (!map.current.getLayer('drawing-line')) {
          map.current.addLayer({
            id: 'drawing-line',
            type: 'line',
            source: 'drawing',
            paint: { 'line-color': '#f59e0b', 'line-width': 2, 'line-dasharray': [3, 2] },
          })
        }
        if (!map.current.getLayer('drawing-points')) {
          map.current.addLayer({
            id: 'drawing-points',
            type: 'circle',
            source: 'drawing',
            filter: ['==', '$type', 'Point'],
            paint: {
              'circle-radius': 5,
              'circle-color': '#f59e0b',
              'circle-stroke-width': 2,
              'circle-stroke-color': '#fff',
            },
          })
        }

        // ── Drawing click handler ─────────────────────────────────────
        map.current!.on('click', e => {
          if (!drawModeRef.current) return
          const pt: [number, number] = [e.lngLat.lng, e.lngLat.lat]
          const newPts = [...drawPointsRef.current, pt]
          drawPointsRef.current = newPts
          setDrawPoints([...newPts])
          updateDrawingSource(newPts)
        })

        setMapLoaded(true)
        loadParcelles(lat, lng)
      })
    }

    navigator.geolocation.getCurrentPosition(
      pos => initMap([pos.coords.longitude, pos.coords.latitude], pos.coords.latitude, pos.coords.longitude),
      ()  => initMap([2.3488, 48.8534], 48.8534, 2.3488)
    )

    return () => {
      active = false
      map.current?.remove()
      map.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const toggleDrawMode = () => {
    const next = !drawMode
    drawModeRef.current = next
    setDrawMode(next)

    if (map.current) {
      if (next) {
        map.current.doubleClickZoom.disable()
        map.current.getCanvas().style.cursor = 'crosshair'
      } else {
        map.current.doubleClickZoom.enable()
        map.current.getCanvas().style.cursor = ''
      }
    }

    if (!next) {
      drawPointsRef.current = []
      setDrawPoints([])
      updateDrawingSource([])
    }
    setSelected(null)
  }

  const finishDrawing = () => {
    const pts = drawPointsRef.current
    if (pts.length < 3) return

    const poly = turfPolygon([[...pts, pts[0]]])
    const surfaceHa = Math.round((area(poly) / 10000) * 100) / 100

    setSelected({ nom: '', culture: '', surface_ha: surfaceHa, geojson: poly.geometry })
    setEditNom('')
    setEditCulture('')
    setSaveSuccess(false)

    // Exit draw mode
    drawModeRef.current = false
    drawPointsRef.current = []
    setDrawMode(false)
    setDrawPoints([])
    updateDrawingSource([])
    if (map.current) {
      map.current.doubleClickZoom.enable()
      map.current.getCanvas().style.cursor = ''
    }
  }

  const saveParcelle = async () => {
    if (!selected || !editNom.trim()) return

    await db.parcelles.add({
      id: uuidv4(),
      exploitation_id: 'poc-exploit',
      user_id: 'poc-user',
      nom: editNom.trim(),
      culture: editCulture.trim(),
      surface_ha: selected.surface_ha,
      geojson: selected.geojson,
      created_at: new Date().toISOString(),
      synced: false,
    })

    // Clear highlight on IGN layer
    if (selectedIdRef.current !== null && map.current) {
      map.current.setFeatureState(
        { source: 'parcelles', id: selectedIdRef.current },
        { selected: false }
      )
      selectedIdRef.current = null
    }

    setSaveSuccess(true)
    setTimeout(() => {
      setSelected(null)
      setSaveSuccess(false)
    }, 1500)
  }

  return (
    <div className="relative w-full h-full">
      <div ref={mapContainer} style={{ width: '100%', height: '100%', minHeight: '400px' }} />

      {/* Draw mode controls */}
      <div className="absolute top-4 left-4 z-10 flex flex-col gap-2">
        <button
          onClick={toggleDrawMode}
          className={`flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-semibold shadow-lg transition-colors ${
            drawMode
              ? 'bg-amber-500 text-white'
              : 'bg-[#2a2a2a] text-gray-300 border border-[#3a3a3a] hover:border-gray-500'
          }`}
        >
          {drawMode ? <X size={14} /> : <Pencil size={14} />}
          {drawMode ? 'Annuler dessin' : 'Dessiner parcelle'}
        </button>

        {drawMode && drawPoints.length >= 3 && (
          <button
            onClick={finishDrawing}
            className="flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-sm font-semibold bg-[#2d5a27] text-white shadow-lg"
          >
            <Check size={14} /> Fermer ({drawPoints.length} pts)
          </button>
        )}

        {drawMode && drawPoints.length > 0 && (
          <button
            onClick={() => {
              const pts = drawPointsRef.current.slice(0, -1)
              drawPointsRef.current = pts
              setDrawPoints([...pts])
              updateDrawingSource(pts)
            }}
            className="flex items-center justify-center gap-1 px-3 py-2 rounded-xl text-xs text-gray-400 bg-[#2a2a2a] border border-[#3a3a3a]"
          >
            <RotateCcw size={12} /> Annuler point
          </button>
        )}
      </div>

      {/* Map legend */}
      <div className="absolute bottom-4 right-4 z-10 bg-[#2a2a2a] border border-[#3a3a3a] rounded-xl px-3 py-2 text-xs text-gray-300 space-y-1">
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 rounded-sm bg-[#2d5a27] opacity-80 inline-block" />
          IGN parcelles
        </div>
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 rounded-sm bg-[#1d4ed8] opacity-80 inline-block" />
          Mes parcelles ({savedParcelles?.length ?? 0})
        </div>
      </div>

      {/* Selected / edit parcel card */}
      {selected && (
        <div className="absolute bottom-4 left-4 right-16 bg-[#2a2a2a] border border-[#3a3a3a] text-white rounded-2xl p-4 shadow-xl">
          {saveSuccess ? (
            <div className="text-center py-3">
              <div className="text-3xl mb-1">✅</div>
              <div className="font-semibold text-[#4ade80] text-sm">Parcelle enregistrée</div>
            </div>
          ) : (
            <>
              <div className="flex justify-between items-center mb-3">
                <span className="text-xs text-gray-400 uppercase tracking-wide">
                  {editNom ? editNom : 'Nouvelle parcelle'}
                </span>
                <button onClick={() => {
                  setSelected(null)
                  if (selectedIdRef.current !== null && map.current) {
                    map.current.setFeatureState(
                      { source: 'parcelles', id: selectedIdRef.current },
                      { selected: false }
                    )
                    selectedIdRef.current = null
                  }
                }}>
                  <X size={16} className="text-gray-500 hover:text-white" />
                </button>
              </div>

              <div className="space-y-2 mb-3">
                <div>
                  <label className="text-xs text-gray-500 block mb-1">Nom de la parcelle *</label>
                  <input
                    type="text"
                    value={editNom}
                    onChange={e => setEditNom(e.target.value)}
                    placeholder="Ex: Parcelle Nord"
                    className="w-full bg-[#1a1a1a] border border-[#3a3a3a] rounded-lg px-3 py-1.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-[#4ade80]"
                  />
                </div>
                <div className="flex gap-2">
                  <div className="flex-1">
                    <label className="text-xs text-gray-500 block mb-1">Culture</label>
                    <input
                      type="text"
                      value={editCulture}
                      onChange={e => setEditCulture(e.target.value)}
                      placeholder="Ex: Blé tendre"
                      className="w-full bg-[#1a1a1a] border border-[#3a3a3a] rounded-lg px-3 py-1.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-[#4ade80]"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-gray-500 block mb-1">Surface</label>
                    <div className="bg-[#1a1a1a] border border-[#3a3a3a] rounded-lg px-3 py-1.5 text-sm text-gray-400">
                      {selected.surface_ha} ha
                    </div>
                  </div>
                </div>
              </div>

              <button
                onClick={saveParcelle}
                disabled={!editNom.trim()}
                className="w-full bg-[#2d5a27] disabled:bg-[#222] disabled:text-gray-600 text-white py-2 rounded-xl font-semibold text-sm transition-colors"
              >
                Enregistrer
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
