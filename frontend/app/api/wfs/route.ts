import { NextRequest, NextResponse } from 'next/server'

// Proxy for IGN WFS — avoids CORS block on browser direct requests
export async function GET(req: NextRequest) {
  const bbox = req.nextUrl.searchParams.get('bbox')
  if (!bbox) return NextResponse.json({ error: 'missing bbox' }, { status: 400 })

  const url =
    `https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature` +
    `&TYPENAMES=AGROENV.ILOTS_ANONYMES&OUTPUTFORMAT=application/json` +
    `&BBOX=${bbox},EPSG:4326&COUNT=200`

  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'fieldlog-pro/1.0' },
    })
    if (!res.ok) {
      const text = await res.text()
      console.error('IGN WFS upstream error', res.status, text)
      return NextResponse.json({ error: 'upstream error', status: res.status }, { status: 502 })
    }
    const data = await res.json()
    return NextResponse.json(data, {
      headers: { 'Cache-Control': 'public, max-age=3600' },
    })
  } catch (e) {
    console.error('IGN WFS proxy error', e)
    return NextResponse.json({ error: 'proxy error' }, { status: 502 })
  }
}