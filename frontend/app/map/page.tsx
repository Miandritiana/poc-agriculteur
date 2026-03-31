'use client'

import dynamic from 'next/dynamic'

const Map = dynamic(() => import('@/components/Map'), { ssr: false })

export default function MapPage() {
  return (
    <div className="h-[calc(100vh-3.5rem)]">
      <Map />
    </div>
  )
}
