'use client'

import { useState, useEffect } from 'react'

/**
 * Runs querier() once (or when deps change) and returns the result.
 * Deliberately avoids liveQuery / useSyncExternalStore — both break with
 * Next.js 16 + Turbopack because Dexie's module is evaluated during SSR,
 * which leaves the db singleton in an unusable state on the client.
 *
 * Use the returned `refresh` function (or increment a dep) to re-run after sync.
 */
export function useDexieQuery<T>(
  querier: () => Promise<T>,
  deps: readonly unknown[] = []
): T | undefined {
  const [result, setResult] = useState<T | undefined>(undefined)

  useEffect(() => {
    let active = true
    querier()
      .then(val => { if (active) setResult(val) })
      .catch(err => console.error('Dexie query error:', err))
    return () => { active = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  return result
}
