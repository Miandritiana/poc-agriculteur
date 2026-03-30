'use client'

import { useEffect, useRef, useState } from 'react'
import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { db } from '@/lib/db'

interface Parcelle {
  id?: string
  nom: string
  culture: string
  surface_ha: number
  geojson: any
}

export default function Map() {
  const mapContainer = useRef<HTMLDivElement>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const [selected, setSelected] = useState<Parcelle | null>(null)

  useEffect(() => {
    if (map.current || !mapContainer.current) return

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords

        map.current = new maplibregl.Map({
          container: mapContainer.current!,
          style: 'https://demotiles.maplibre.org/style.json',
          center: [longitude, latitude],
          zoom: 14,
        })

        map.current.addControl(new maplibregl.NavigationControl(), 'top-right')

        map.current.on('load', () => {
          fetchParcelles(latitude, longitude)
        })
      },
      () => {
        // fallback to France center
        map.current = new maplibregl.Map({
          container: mapContainer.current!,
          style: 'https://demotiles.maplibre.org/style.json',
          center: [2.3488, 48.8534],
          zoom: 12,
        })
        map.current.addControl(new maplibregl.NavigationControl(), 'top-right')
      }
    )

    return () => {
      map.current?.remove()
      map.current = null
    }
  }, [])

  const fetchParcelles = async (lat: number, lng: number) => {
    try {
      const url = `https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=RPG.LATEST:parcelles_graphiques&OUTPUTFORMAT=application/json&COUNT=50&CQL_FILTER=DWITHIN(geom,POINT(${lng} ${lat}),2000,meters)`
      const res = await fetch(url)
      const data = await res.json()

      if (!map.current || !data.features?.length) return

      map.current.addSource('parcelles', {
        type: 'geojson',
        data: data,
      })

      map.current.addLayer({
        id: 'parcelles-fill',
        type: 'fill',
        source: 'parcelles',
        paint: {
          'fill-color': '#2d5a27',
          'fill-opacity': 0.5,
        },
      })

      map.current.addLayer({
        id: 'parcelles-outline',
        type: 'line',
        source: 'parcelles',
        paint: {
          'line-color': '#4ade80',
          'line-width': 2,
        },
      })

      map.current.on('click', 'parcelles-fill', (e) => {
        const feature = e.features?.[0]
        if (!feature) return
        setSelected({
          nom: feature.properties?.nom_ilot || 'Parcelle',
          culture: feature.properties?.code_cultu || 'Unknown',
          surface_ha: feature.properties?.surf_parc || 0,
          geojson: feature.geometry,
        })
      })

      map.current.on('mouseenter', 'parcelles-fill', () => {
        map.current!.getCanvas().style.cursor = 'pointer'
      })
      map.current.on('mouseleave', 'parcelles-fill', () => {
        map.current!.getCanvas().style.cursor = ''
      })
    } catch (e) {
      console.error('Failed to fetch parcelles IGN', e)
    }
  }

  const saveParcelle = async () => {
    if (!selected) return
    await db.parcelles.add({
      exploitation_id: 'poc-exploit',
      user_id: 'poc-user',
      nom: selected.nom,
      culture: selected.culture,
      surface_ha: selected.surface_ha,
      geojson: selected.geojson,
      synced: false,
      updated_at: new Date().toISOString(),
    })
    setSelected(null)
    alert('Parcelle saved! ✅')
  }

  return (
    <div className="relative w-full h-full">
      <div ref={mapContainer} style={{ width: '100%', height: '100%', minHeight: '400px' }} />

      {/* Selected parcel card */}
      {selected && (
        <div className="absolute bottom-4 left-4 right-4 bg-white text-black rounded-2xl p-4 shadow-xl">
          <div className="flex justify-between items-start mb-2">
            <span className="text-xs text-gray-500 uppercase">Selected Parcel</span>
            <button onClick={() => setSelected(null)} className="text-gray-400">✕</button>
          </div>
          <h2 className="text-xl font-bold mb-3">{selected.nom}</h2>
          <div className="flex justify-between text-sm text-gray-600 mb-4">
            <div>
              <div className="text-xs uppercase text-gray-400">Surface Area</div>
              <div className="font-semibold">{selected.surface_ha} ha</div>
            </div>
            <div>
              <div className="text-xs uppercase text-gray-400">Culture</div>
              <div className="font-semibold">{selected.culture}</div>
            </div>
          </div>
          <button
            onClick={saveParcelle}
            className="w-full bg-[#2d5a27] text-white py-2 rounded-xl font-semibold"
          >
            Save Parcel ✅
          </button>
        </div>
      )}
    </div>
  )
}