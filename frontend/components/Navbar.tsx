'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { SyncStatus } from './SyncStatus'
import { useEffect, useState } from 'react'
import { startAutoSync } from '@/lib/sync'
import { usePWA } from '@/hooks/use-pwa'
import { Download, WifiOff } from 'lucide-react'

const links = [
  { href: '/',             label: '🏠 Accueil' },
  { href: '/map',          label: '🗺️ Carte'   },
  { href: '/intervention', label: '💊 Intervention' },
  { href: '/ift',          label: '📊 IFT'     },
  { href: '/export',       label: '📄 Export'  },
]

export function Navbar() {
  const pathname = usePathname()
  const { canInstall, install, isOffline } = usePWA()
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    // Delay state update to avoid synchronous cascading render warning
    Promise.resolve().then(() => setMounted(true))
  }, [])

  // Start auto-sync once at app level
  useEffect(() => {
    startAutoSync()
  }, [])

  return (
    <>
      <header className="w-full bg-white border-b border-gray-200 shadow-sm sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">

          {/* Logo */}
          <Link href="/" className="font-semibold text-green-700 text-base tracking-tight">
            🌱 FieldLog Pro
          </Link>

          {/* Nav links — hidden on mobile, visible md+ */}
          <nav className="hidden md:flex items-center gap-1">
            {links.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                className={`px-3 py-1.5 rounded-md text-sm transition-colors ${
                  pathname === href
                    ? 'bg-green-100 text-green-800 font-medium'
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                {label}
              </Link>
            ))}
          </nav>

          {/* Right side: install button + sync status */}
          <div className="flex items-center gap-2">
            {mounted && canInstall && (
              <button
                onClick={install}
                className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 bg-green-600 text-white text-xs font-medium rounded-full hover:bg-green-700 transition-colors"
                title="Installer l'application"
              >
                <Download size={12} />
                Installer
              </button>
            )}
            <SyncStatus />
          </div>
        </div>

        {/* Offline banner */}
        {mounted && isOffline && (
          <div className="flex items-center justify-center gap-2 bg-orange-500 text-white text-xs font-medium py-1.5">
            <WifiOff size={13} />
            Mode hors-ligne — les données sont sauvegardées localement
          </div>
        )}
      </header>

      {/* Mobile bottom nav */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 flex justify-around z-50">
        {links.map(({ href, label }) => {
          const [icon, ...rest] = label.split(' ')
          return (
            <Link
              key={href}
              href={href}
              className={`flex flex-col items-center py-2 px-3 text-xs transition-colors ${
                pathname === href ? 'text-green-700 font-medium' : 'text-gray-500'
              }`}
            >
              <span className="text-lg leading-none">{icon}</span>
              <span>{rest.join(' ')}</span>
            </Link>
          )
        })}

        {/* Mobile install button in bottom nav */}
        {mounted && canInstall && (
          <button
            onClick={install}
            className="flex flex-col items-center py-2 px-3 text-xs text-green-600 font-medium"
          >
            <Download size={18} className="mb-0.5" />
            <span>Installer</span>
          </button>
        )}
      </nav>
    </>
  )
}