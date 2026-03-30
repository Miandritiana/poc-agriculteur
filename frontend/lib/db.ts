import Dexie, { Table } from 'dexie'

export interface Parcelle {
  id?: string
  exploitation_id: string
  user_id: string
  nom: string
  culture: string
  surface_ha: number
  geojson: object
  synced: boolean
  updated_at: string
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
  synced: boolean
  updated_at: string
}

class FieldLogDB extends Dexie {
  parcelles!: Table<Parcelle>
  interventions!: Table<Intervention>

  constructor() {
    super('fieldlog-pro')
    this.version(1).stores({
      parcelles: '++id, exploitation_id, user_id, synced',
      interventions: '++id, parcelle_id, user_id, exploitation_id, synced',
    })
  }
}

export const db = new FieldLogDB()