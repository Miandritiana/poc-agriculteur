'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { SyncStatus } from './SyncStatus'
import { useEffect } from 'react'
import { startAutoSync } from '@/lib/sync'

const links = [
  { href: '/',             label: '🏠 Accueil' },
  { href: '/map',          label: '🗺️ Carte'   },
  { href: '/intervention', label: '💊 Intervention' },
  { href: '/ift',          label: '📊 IFT'     },
  { href: '/export',       label: '📄 Export'  },
]

export function Navbar() {
  const pathname = usePathname()

  // Start auto-sync once at app level
  useEffect(() => {
    startAutoSync()
  }, [])

  return (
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

        {/* Sync status badge */}
        <SyncStatus />
      </div>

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
      </nav>
    </header>
  )
}