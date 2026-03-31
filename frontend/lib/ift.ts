/**
 * IFT — Indice de Fréquence de Traitement
 * CDC formula: IFT = (dose_appliquée ÷ dose_homologuée) × (surface_traitée ÷ surface_parcelle)
 *
 * Isolated in its own module so it can be reused as-is in React Native V1.
 */

import { db, Intervention, Parcelle } from './db'

export interface IFTIntervention {
  id: string
  date_intervention: string
  produit_nom: string
  produit_amm: string
  dose_appliquee: number
  dose_homologuee: number
  surface_traitee: number
  ift: number
}

export interface IFTParcelleResult {
  parcelle_id: string
  parcelle_nom: string
  parcelle_culture: string
  surface_ha: number
  ift_total: number
  interventions: IFTIntervention[]
}

export interface IFTExploitationResult {
  exploitation_id: string
  ift_global: number
  ift_par_parcelle: IFTParcelleResult[]
  total_interventions: number
  surface_totale_ha: number
}

/** Single IFT calculation — pure function, no side effects */
export function computeIFT(
  dose_appliquee: number,
  dose_homologuee: number,
  surface_traitee: number,
  surface_parcelle: number
): number {
  if (!dose_homologuee || !surface_parcelle) return 0
  return (dose_appliquee / dose_homologuee) * (surface_traitee / surface_parcelle)
}

/** Load all data from Dexie and compute IFT for every parcelle */
export async function computeIFTExploitation(
  exploitation_id: string = 'poc-exploit'
): Promise<IFTExploitationResult> {
  const [parcelles, interventions] = await Promise.all([
    db.parcelles.filter(p => p.exploitation_id === exploitation_id).toArray(),
    db.interventions.filter(i => i.exploitation_id === exploitation_id).toArray(),
  ])

  const parcelleMap = new Map<string, Parcelle>(
    parcelles.map(p => [String(p.id), p])
  )

  // Group interventions by parcelle_id
  const byParcelle = new Map<string, Intervention[]>()
  for (const itv of interventions) {
    const pid = String(itv.parcelle_id)
    if (!byParcelle.has(pid)) byParcelle.set(pid, [])
    byParcelle.get(pid)!.push(itv)
  }

  const ift_par_parcelle: IFTParcelleResult[] = []

  for (const parcelle of parcelles) {
    const pid = String(parcelle.id)
    const pInterventions = byParcelle.get(pid) ?? []

    const itvResults: IFTIntervention[] = pInterventions.map(itv => {
      const ift = computeIFT(
        itv.dose_appliquee,
        itv.dose_homologuee,
        itv.surface_traitee,
        parcelle.surface_ha
      )
      return {
        id: String(itv.id),
        date_intervention: itv.date_intervention,
        produit_nom: itv.produit_nom,
        produit_amm: itv.produit_amm,
        dose_appliquee: itv.dose_appliquee,
        dose_homologuee: itv.dose_homologuee,
        surface_traitee: itv.surface_traitee,
        ift: Math.round(ift * 1000) / 1000,
      }
    })

    const ift_total = itvResults.reduce((sum, i) => sum + i.ift, 0)

    ift_par_parcelle.push({
      parcelle_id: pid,
      parcelle_nom: parcelle.nom,
      parcelle_culture: parcelle.culture,
      surface_ha: parcelle.surface_ha,
      ift_total: Math.round(ift_total * 1000) / 1000,
      interventions: itvResults.sort((a, b) =>
        a.date_intervention.localeCompare(b.date_intervention)
      ),
    })
  }

  const ift_global = ift_par_parcelle.reduce((sum, p) => sum + p.ift_total, 0)
  const surface_totale_ha = parcelles.reduce((sum, p) => sum + (p.surface_ha || 0), 0)
  const total_interventions = interventions.length

  return {
    exploitation_id,
    ift_global: Math.round(ift_global * 1000) / 1000,
    ift_par_parcelle,
    total_interventions,
    surface_totale_ha: Math.round(surface_totale_ha * 100) / 100,
  }
}
