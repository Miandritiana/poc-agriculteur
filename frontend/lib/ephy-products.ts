// E-PHY seed list — subset of common French agricultural products
// Source: ANSES E-PHY database (https://ephy.anses.fr)
// Replace with full CSV import in production (Chantier 3 upgrade path)

export interface EphyProduit {
  amm: string
  nom_commercial: string
  substance_active: string
  type_produit: 'herbicide' | 'fongicide' | 'insecticide' | 'molluscicide' | 'autre'
  culture_cible: string
  dose_homologuee: number
  unite: 'L/ha' | 'kg/ha' | 'g/ha'
  ift_reference: number
}

export const EPHY_PRODUITS: EphyProduit[] = [
  // ── Herbicides ──────────────────────────────────────────────────────────────
  {
    amm: '2090076',
    nom_commercial: 'Roundup Flexis',
    substance_active: 'Glyphosate',
    type_produit: 'herbicide',
    culture_cible: 'toutes cultures',
    dose_homologuee: 3.6,
    unite: 'L/ha',
    ift_reference: 1,
  },
  {
    amm: '2050390',
    nom_commercial: 'Starane Premium',
    substance_active: 'Fluroxypyr',
    type_produit: 'herbicide',
    culture_cible: 'blé tendre',
    dose_homologuee: 1.0,
    unite: 'L/ha',
    ift_reference: 1,
  },
  {
    amm: '9800388',
    nom_commercial: 'Atlantis WG',
    substance_active: 'Mesosulfuron + Iodosulfuron',
    type_produit: 'herbicide',
    culture_cible: 'blé tendre',
    dose_homologuee: 0.5,
    unite: 'kg/ha',
    ift_reference: 1,
  },
  {
    amm: '2050183',
    nom_commercial: 'Kerb Flo',
    substance_active: 'Propyzamide',
    type_produit: 'herbicide',
    culture_cible: 'colza',
    dose_homologuee: 2.0,
    unite: 'L/ha',
    ift_reference: 1,
  },
  // ── Fongicides ──────────────────────────────────────────────────────────────
  {
    amm: '2050072',
    nom_commercial: 'Opus Team',
    substance_active: 'Epoxiconazole + Fenpropimorph',
    type_produit: 'fongicide',
    culture_cible: 'blé tendre',
    dose_homologuee: 1.5,
    unite: 'L/ha',
    ift_reference: 1,
  },
  {
    amm: '2050494',
    nom_commercial: 'Proline EC 280',
    substance_active: 'Prothioconazole',
    type_produit: 'fongicide',
    culture_cible: 'blé tendre, orge',
    dose_homologuee: 0.8,
    unite: 'L/ha',
    ift_reference: 1,
  },
  {
    amm: '2050231',
    nom_commercial: 'Amistar',
    substance_active: 'Azoxystrobine',
    type_produit: 'fongicide',
    culture_cible: 'colza, blé tendre',
    dose_homologuee: 1.0,
    unite: 'L/ha',
    ift_reference: 1,
  },
  {
    amm: '9800234',
    nom_commercial: 'Retengo Plus',
    substance_active: 'Pyraclostrobine + Epoxiconazole',
    type_produit: 'fongicide',
    culture_cible: 'blé tendre, orge',
    dose_homologuee: 1.0,
    unite: 'L/ha',
    ift_reference: 1,
  },
  // ── Insecticides ─────────────────────────────────────────────────────────────
  {
    amm: '2050159',
    nom_commercial: 'Karate Zeon',
    substance_active: 'Lambda-cyhalothrine',
    type_produit: 'insecticide',
    culture_cible: 'colza, blé tendre',
    dose_homologuee: 0.075,
    unite: 'L/ha',
    ift_reference: 1,
  },
  {
    amm: '9800444',
    nom_commercial: 'Plenum 50 WG',
    substance_active: 'Pymétrozine',
    type_produit: 'insecticide',
    culture_cible: 'pomme de terre',
    dose_homologuee: 0.4,
    unite: 'kg/ha',
    ift_reference: 1,
  },
]

// Quick lookup by AMM number (barcode scan result)
export function findByAMM(amm: string): EphyProduit | undefined {
  return EPHY_PRODUITS.find(p => p.amm === amm.trim())
}

// Search by name (partial, case-insensitive)
export function searchByName(query: string): EphyProduit[] {
  const q = query.toLowerCase()
  return EPHY_PRODUITS.filter(
    p =>
      p.nom_commercial.toLowerCase().includes(q) ||
      p.substance_active.toLowerCase().includes(q)
  )
}