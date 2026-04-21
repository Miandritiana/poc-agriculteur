'use client'

import dynamic from 'next/dynamic'

// Dynamically import with SSR disabled — camera API only exists in the browser
const BarcodeScanner = dynamic(
  () => import('./BarcodeScanner'),
  {
    ssr: false,
    loading: () => (
      <div className="fixed inset-0 bg-black z-50 flex items-center justify-center">
        <div className="text-white text-sm">Chargement de la caméra...</div>
      </div>
    ),
  }
)

export default BarcodeScanner