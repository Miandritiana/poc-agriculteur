import { db, Produit } from './db'

export type EphyProduit = Produit

const API_URL = '/api/backend'

/**
 * Synchronize the local E-PHY database with the backend.
 * In a real app, this would use a 'since' timestamp for differential updates.
 */
export async function syncEphyWithBackend() {
  try {
    console.log('[E-PHY] starting sync...')
    const res = await fetch(`${API_URL}/produits`)
    if (!res.ok) {
      const errorText = await res.text().catch(() => 'No detail')
      throw new Error(`E-PHY sync failed: ${res.status} - ${errorText}`)
    }

    const products: EphyProduit[] = await res.json()
    if (!products || !Array.isArray(products)) {
      console.warn('[E-PHY] invalid products data received')
      return
    }

    if (!products.length) {
      console.log('[E-PHY] no products to sync')
      return
    }

    // Primary key is now 'amm' — bulkPut correctly upserts by AMM number
    await db.produits.bulkPut(
      products.map(p => ({ ...p, synced: true }))
    )
    console.log(`[E-PHY] synced ${products.length} products into IndexedDB`)
  } catch (e) {
    console.error('[E-PHY] sync error:', e)
  }
}

/** Quick lookup by AMM number (amm is now the primary key) */
export async function findByAMM(amm: string): Promise<EphyProduit | undefined> {
  return await db.produits.get(amm.trim())
}

/** Quick lookup by GTIN/EAN number (barcode scan result) */
export async function findByGTIN(gtin: string): Promise<EphyProduit | undefined> {
  return await db.produits.where('gtin').equals(gtin.trim()).first()
}

/** Search by name or substance (partial, case-insensitive) */
export async function searchByName(query: string): Promise<EphyProduit[]> {
  const q = query.toLowerCase()
  return await db.produits
    .filter(p => 
      p.nom_commercial.toLowerCase().includes(q) || 
      p.substance_active.toLowerCase().includes(q)
    )
    .limit(20)
    .toArray()
}

/** Get top common products for initial display */
export async function getCommonProduits(): Promise<EphyProduit[]> {
  return await db.produits.limit(10).toArray()
}