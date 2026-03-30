import { db } from './db'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000'

export async function syncToBackend() {
  if (!navigator.onLine) return

  // Sync parcelles
  const unsyncedParcelles = await db.parcelles
    .where('synced')
    .equals(0)
    .toArray()

  for (const parcelle of unsyncedParcelles) {
    try {
      await fetch(`${API_URL}/parcelles`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parcelle),
      })
      await db.parcelles.update(parcelle.id!, { synced: true })
    } catch (e) {
      console.error('Sync parcelle failed', e)
    }
  }

  // Sync interventions
  const unsyncedInterventions = await db.interventions
    .where('synced')
    .equals(0)
    .toArray()

  for (const intervention of unsyncedInterventions) {
    try {
      await fetch(`${API_URL}/interventions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(intervention),
      })
      await db.interventions.update(intervention.id!, { synced: true })
    } catch (e) {
      console.error('Sync intervention failed', e)
    }
  }
}