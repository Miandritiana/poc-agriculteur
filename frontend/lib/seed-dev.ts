/**
 * DEV-ONLY seed utility
 * Seeds IndexedDB (fieldlog-pro) with realistic test data for exploitation 'poc-exploit'.
 * Call seedDevData() from the browser console or the /dev/seed page.
 * Never import this in production code.
 */
import { db } from './db'

export async function seedDevData() {
  // Clear existing poc-exploit data for a clean slate
  await db.parcelles.where('exploitation_id').equals('poc-exploit').delete()
  await db.interventions.where('exploitation_id').equals('poc-exploit').delete()

  // ── Parcelles ─────────────────────────────────────────────────────────────
  const p1 = await db.parcelles.add({
    exploitation_id: 'poc-exploit',
    user_id: 'user-dev',
    nom: 'La Grande Plaine',
    culture: 'Blé tendre',
    surface_ha: 14.5,
    geojson: {},
    synced: false,
  })

  const p2 = await db.parcelles.add({
    exploitation_id: 'poc-exploit',
    user_id: 'user-dev',
    nom: 'Les Acacias',
    culture: 'Colza',
    surface_ha: 8.2,
    geojson: {},
    synced: false,
  })

  const p3 = await db.parcelles.add({
    exploitation_id: 'poc-exploit',
    user_id: 'user-dev',
    nom: 'Bas du Moulin',
    culture: 'Orge d\'hiver',
    surface_ha: 6.0,
    geojson: {},
    synced: false,
  })

  // ── Interventions ─────────────────────────────────────────────────────────
  // Parcelle 1 — Blé tendre (14.5 ha)
  // IFT = (3.0/4.0) × (14.5/14.5) = 0.750
  await db.interventions.add({
    exploitation_id: 'poc-exploit',
    user_id: 'user-dev',
    parcelle_id: String(p1),
    date_intervention: '2024-03-10',
    produit_nom: 'Roundup 360 SL',
    produit_amm: '2090017',
    dose_appliquee: 3.0,
    dose_homologuee: 4.0,
    surface_traitee: 14.5,
    synced: false,
  })

  // IFT = (0.8/1.0) × (10.0/14.5) = 0.552
  await db.interventions.add({
    exploitation_id: 'poc-exploit',
    user_id: 'user-dev',
    parcelle_id: String(p1),
    date_intervention: '2024-04-22',
    produit_nom: 'Opus Team',
    produit_amm: '9800123',
    dose_appliquee: 0.8,
    dose_homologuee: 1.0,
    surface_traitee: 10.0,
    synced: false,
  })

  // Parcelle 2 — Colza (8.2 ha)
  // IFT = (1.5/2.0) × (8.2/8.2) = 0.750
  await db.interventions.add({
    exploitation_id: 'poc-exploit',
    user_id: 'user-dev',
    parcelle_id: String(p2),
    date_intervention: '2024-02-15',
    produit_nom: 'Karate Zeon',
    produit_amm: '9700456',
    dose_appliquee: 1.5,
    dose_homologuee: 2.0,
    surface_traitee: 8.2,
    synced: false,
  })

  // Parcelle 3 — Orge d'hiver (6.0 ha) — no interventions (edge case)

  console.log('✅ Seed complete:', {
    parcelles: [p1, p2, p3],
    interventions: 3,
  })

  return { parcelles: 3, interventions: 3 }
}
