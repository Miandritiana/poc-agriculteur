import { NextRequest, NextResponse } from 'next/server'

export async function GET(req: NextRequest) {
  const bbox = req.nextUrl.searchParams.get('bbox')
  if (!bbox) return NextResponse.json({ error: 'missing bbox' }, { status: 400 })

  // Try multiple IGN WFS layer names — the API changed layer names in 2024
  const layers = [
    'RPG.LATEST:parcelles_graphiques',
    'RPG.2023:parcelles_graphiques',
    'RPG.2024:parcelles_graphiques',
    'RPG.2024:ilots_anonymes',
    'RPG.2023:ilots_de_reference',
  ]

  for (const layer of layers) {
    const url =
      `https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature` +
      `&TYPENAMES=${layer}&OUTPUTFORMAT=application/json` +
      `&BBOX=${bbox},EPSG:4326&COUNT=100`

    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'fieldlog-pro/1.0' },
        signal: AbortSignal.timeout(8000),
      })

      if (res.ok) {
        const data = await res.json()
        // Check it's actually a valid GeoJSON FeatureCollection
        if (data?.type === 'FeatureCollection') {
          return NextResponse.json(data, {
            headers: { 'Cache-Control': 'public, max-age=3600' },
          })
        }
      }
    } catch (e) {
      console.error(`WFS layer ${layer} failed:`, e)
    }
  }

  // All layers failed — return empty FeatureCollection (graceful degradation)
  console.warn('All IGN WFS layers failed for bbox:', bbox)
  return NextResponse.json(
    { type: 'FeatureCollection', features: [] },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}