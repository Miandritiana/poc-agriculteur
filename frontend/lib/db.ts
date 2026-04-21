import Dexie, { Table } from 'dexie'

export interface Parcelle {
  id?: string
  exploitation_id: string
  user_id: string
  nom: string
  culture: string
  surface_ha: number
  geojson: object
  created_at?: string       // ISO timestamp set on device at creation
  synced: boolean
}

export interface Intervention {
  id?: string
  exploitation_id: string
  user_id: string
  parcelle_id: string
  date_intervention: string
  produit_nom: string
  produit_amm: string
  dose_appliquee: number
  dose_homologuee: number
  surface_traitee: number
  dar?: number              // Délai Avant Récolte (jours)
  dre?: number              // Délai de Rentrée (heures)
  created_at?: string       // ISO timestamp set on device at creation
  synced: boolean
}

// CDC required: produits from E-PHY / barcode scan
export interface Produit {
  id?: string
  amm: string               // N° AMM homologation (unique key)
  gtin?: string             // EAN-13 barcode
  nom_commercial: string
  substance_active: string
  type_produit: string      // herbicide | fongicide | insecticide | etc.
  dose_homologuee: number   // L/ha or kg/ha
  unite: string             // 'L/ha' | 'kg/ha' | 'g/ha'
  culture_cible: string
  ift_reference: number     // IFT reference dose for calculation
  synced: boolean
}

// CDC required: stock management per exploitation
export interface Stock {
  id?: string
  exploitation_id: string
  user_id: string
  produit_amm: string       // FK → Produit.amm
  produit_nom: string
  quantite: number
  unite: string             // 'L' | 'kg' | 'g'
  date_achat?: string
  date_expiration?: string
  lot?: string
  synced: boolean
}

// Cache for IGN WFS responses — enables offline map display
export interface ParcellesCache {
  cache_key: string   // rounded lat_lng, e.g. "48.8_2.3"
  lat: number
  lng: number
  geojson: object     // full GeoJSON FeatureCollection from IGN
  cached_at: string
}

class FieldLogDB extends Dexie {
  parcelles!: Table<Parcelle>
  interventions!: Table<Intervention>
  produits!: Table<Produit>
  stock!: Table<Stock>
  parcelles_cache!: Table<ParcellesCache>

  constructor() {
    super('fieldlog-pro')

    // If another tab opens a newer schema version, close this connection so the
    // upgrade isn't blocked indefinitely (which would cause all queries to hang).
    this.on('versionchange', () => {
      this.close()
    })

    // version 1 — original schema (DO NOT MODIFY)
    this.version(1).stores({
      parcelles: '++id, exploitation_id, user_id, synced',
      interventions: '++id, parcelle_id, user_id, exploitation_id, synced',
    })

    // version 2 — adds produits + stock (migration-safe)
    this.version(2).stores({
      parcelles: '++id, exploitation_id, user_id, synced',
      interventions: '++id, parcelle_id, user_id, exploitation_id, synced',
      produits: '++id, amm, type_produit, synced',
      stock: '++id, exploitation_id, user_id, produit_amm, synced',
    })

    // version 3 — adds IGN parcelles cache for offline map
    this.version(3).stores({
      parcelles: '++id, exploitation_id, user_id, synced',
      interventions: '++id, parcelle_id, user_id, exploitation_id, synced',
      produits: '++id, amm, type_produit, synced',
      stock: '++id, exploitation_id, user_id, produit_amm, synced',
      parcelles_cache: 'cache_key, cached_at',
    })

    // version 4 — adds gtin to produits
    this.version(4).stores({
      parcelles: '++id, exploitation_id, user_id, synced',
      interventions: '++id, parcelle_id, user_id, exploitation_id, synced',
      produits: '++id, amm, gtin, type_produit, synced',
      stock: '++id, exploitation_id, user_id, produit_amm, synced',
      parcelles_cache: 'cache_key, cached_at',
    })

    // version 5 — adds dar and dre to interventions
    this.version(5).stores({
      parcelles: '++id, exploitation_id, user_id, synced',
      interventions: '++id, parcelle_id, user_id, exploitation_id, synced',
      produits: '++id, amm, gtin, type_produit, synced',
      stock: '++id, exploitation_id, user_id, produit_amm, synced',
      parcelles_cache: 'cache_key, cached_at',
    })

    // version 6 — drop produits so we can change its primary key.
    // Dexie forbids in-place primary key changes; drop + recreate is the only way.
    this.version(6).stores({
      parcelles: '++id, exploitation_id, user_id, synced',
      interventions: '++id, parcelle_id, user_id, exploitation_id, synced',
      produits: null,
      stock: '++id, exploitation_id, user_id, produit_amm, synced',
      parcelles_cache: 'cache_key, cached_at',
    })

    // version 7 — recreate produits with amm as primary key.
    // amm is the natural unique identifier; bulkPut now correctly upserts by AMM.
    this.version(7).stores({
      parcelles: '++id, exploitation_id, user_id, synced',
      interventions: '++id, parcelle_id, user_id, exploitation_id, synced',
      produits: 'amm, id, gtin, type_produit, synced',
      stock: '++id, exploitation_id, user_id, produit_amm, synced',
      parcelles_cache: 'cache_key, cached_at',
    })

  }
}

// Guard: only instantiate Dexie in the browser.
// Next.js SSR evaluates client-component imports on the server — Dexie fails
// silently there, which corrupts the singleton used on the client.
export const db: FieldLogDB = typeof window !== 'undefined'
  ? new FieldLogDB()
  : (null as unknown as FieldLogDB)