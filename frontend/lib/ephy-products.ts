import { db, Produit } from './db'

export type EphyProduit = Produit

const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000').replace(/\/$/, '')

/**
 * Synchronize the local E-PHY database with the backend.
 * In a real app, this would use a 'since' timestamp for differential updates.
 */
export async function syncEphyWithBackend() {
  try {
    const res = await fetch(`${API_URL}/produits/`)
    if (!res.ok) throw new Error(`E-PHY sync failed: ${res.status}`)
    
    const products: EphyProduit[] = await res.json()
    
    // Bulk put to Dexie (upsert based on ID if primary key is 'id' or 'amm')
    // Since our Dexie schema for 'produits' is '++id, amm, ...', it will use 'id'.
    await db.produits.bulkPut(products.map(p => ({ ...p, synced: true })))
    console.log(`Synced ${products.length} E-PHY products.`)
  } catch (e) {
    console.error('E-PHY sync error:', e)
  }
}

/** Quick lookup by AMM number */
export async function findByAMM(amm: string): Promise<EphyProduit | undefined> {
  return await db.produits.where('amm').equals(amm.trim()).first()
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