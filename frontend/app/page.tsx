'use client'

import { useSync } from '@/hooks/use-sync'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { Pill, BarChart2, FileText, User, Wifi, WifiOff, Loader2, AlertCircle, Tractor } from 'lucide-react'

const Map = dynamic(() => import('@/components/Map'), { ssr: false })

export default function Home() {
  const { status } = useSync()
  const router = useRouter()

  const syncColors: Record<string, string> = {
    synced: '#4ade80',
    pending: '#facc15',
    syncing: '#60a5fa',
    error: '#f87171',
  }

  const syncLabels: Record<string, string> = {
    synced: 'Synced',
    pending: 'Pending',
    syncing: 'Syncing...',
    error: 'Sync Error',
  }

  const SyncIcon = {
    synced: Wifi,
    pending: WifiOff,
    syncing: Loader2,
    error: AlertCircle,
  }[status]

  return (
    <main className="flex flex-col h-screen bg-[#1a1a1a] text-white">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-[#1a1a1a] z-10">
        <div className="flex items-center gap-2">
          <Tractor size={20} className="text-green-400" />
          <span className="font-bold text-white tracking-wide">FIELDLOG PRO</span>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 bg-[#2a2a2a] px-3 py-1 rounded-full text-xs">
            <span
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: syncColors[status] }}
            />
            <SyncIcon size={12} className="text-gray-300" />
            <span className="text-gray-300">{syncLabels[status]}</span>
          </div>
          <User size={20} className="text-gray-400" />
        </div>
      </div>

      {/* Map — fix height */}
      <div className="flex-1 relative overflow-hidden">
        <Map />
      </div>

      {/* Bottom navigation */}
      <div className="flex justify-around items-center px-4 py-3 bg-[#1a1a1a] border-t border-[#2a2a2a]">
        <button
          onClick={() => router.push('/intervention')}
          className="flex flex-col items-center gap-1 text-gray-400 hover:text-white"
        >
          <Pill size={20} />
          <span className="text-xs">INTERVENTION</span>
        </button>
        <button
          onClick={() => router.push('/ift')}
          className="flex flex-col items-center gap-1 text-gray-400 hover:text-white"
        >
          <BarChart2 size={20} />
          <span className="text-xs">IFT</span>
        </button>
        <button
          onClick={() => router.push('/export')}
          className="flex flex-col items-center gap-1 text-gray-400 hover:text-white"
        >
          <FileText size={20} />
          <span className="text-xs">EXPORT</span>
        </button>
      </div>
    </main>
  )
}