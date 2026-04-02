'use client'

import { useState, useEffect } from 'react'
import { db } from '@/lib/db'
import { v4 as uuidv4 } from 'uuid'
import BarcodeScannerDynamic from '@/components/BarcodeScannerDynamic'
import { findByAMM, findByGTIN, searchByName, getCommonProduits, EphyProduit } from '@/lib/ephy-products'

interface Parcelle {
  id: string
  nom: string
  culture: string
  surface_ha: number
}

type Step = 'parcelle' | 'produit' | 'details' | 'confirm'

const EXPLOITATION_ID = 'poc-exploit'
const USER_ID = 'default-user'

export default function InterventionPage() {
  const [step, setStep] = useState<Step>('parcelle')
  const [parcelles, setParcelles] = useState<Parcelle[]>([])
  const [selectedParcelle, setSelectedParcelle] = useState<Parcelle | null>(null)
  const [showScanner, setShowScanner] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<EphyProduit[]>([])
  const [selectedProduit, setSelectedProduit] = useState<EphyProduit | null>(null)
  const [scanError, setScanError] = useState<string | null>(null)
  const [dateIntervention, setDateIntervention] = useState(new Date().toISOString().split('T')[0])
  const [doseAppliquee, setDoseAppliquee] = useState('')
  const [surfaceTraitee, setSurfaceTraitee] = useState('')
  const [dar, setDar] = useState('')
  const [dre, setDre] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    db.parcelles.toArray().then(rows => setParcelles(rows as Parcelle[]))
    // Load initial products
    getCommonProduits().then(setSearchResults)
  }, [])

  useEffect(() => {
    if (searchQuery.length < 2) { 
      getCommonProduits().then(setSearchResults)
      return 
    }
    searchByName(searchQuery).then(setSearchResults)
  }, [searchQuery])

  useEffect(() => {
    if (selectedParcelle) setSurfaceTraitee(String(selectedParcelle.surface_ha))
  }, [selectedParcelle])

  async function handleScan(code: string) {
    setShowScanner(false)
    setScanError(null)
    
    // 1. Try lookup by AMM (exact number)
    let found = await findByAMM(code)
    
    // 2. If not found, try lookup by GTIN (barcode EAN-13)
    if (!found) {
      found = await findByGTIN(code)
    }

    if (found) {
      setSelectedProduit(found)
      setDoseAppliquee(String(found.dose_homologuee))
      setStep('details')
    } else {
      setScanError(`Code "${code}" non trouvé dans E-PHY. Recherchez manuellement.`)
      setSearchQuery(code)
    }
  }

  async function handleSave() {
    if (!selectedParcelle || !selectedProduit) return
    setSaving(true)
    try {
      await db.interventions.add({
        id: uuidv4(),
        exploitation_id: EXPLOITATION_ID,
        user_id: USER_ID,
        parcelle_id: selectedParcelle.id,
        date_intervention: dateIntervention,
        produit_nom: selectedProduit.nom_commercial,
        produit_amm: selectedProduit.amm,
        dose_appliquee: parseFloat(doseAppliquee),
        dose_homologuee: selectedProduit.dose_homologuee,
        surface_traitee: parseFloat(surfaceTraitee),
        dar: dar ? parseInt(dar) : undefined,
        dre: dre ? parseInt(dre) : undefined,
        synced: false,
      })
      setSaved(true)
    } catch (e) {
      console.error('Save intervention failed', e)
    } finally {
      setSaving(false)
    }
  }

  function reset() {
    setStep('parcelle')
    setSelectedParcelle(null)
    setSelectedProduit(null)
    setSearchQuery('')
    setDoseAppliquee('')
    setSurfaceTraitee('')
    setSaved(false)
    setScanError(null)
  }

  const ift =
    selectedProduit && doseAppliquee && surfaceTraitee && selectedParcelle?.surface_ha
      ? ((parseFloat(doseAppliquee) / selectedProduit.dose_homologuee) *
         (parseFloat(surfaceTraitee) / selectedParcelle.surface_ha)).toFixed(3)
      : null

  if (saved) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6 bg-gray-50">
        <div className="text-6xl mb-4">✅</div>
        <h1 className="text-xl font-semibold text-gray-800 mb-2">Intervention enregistree</h1>
        <p className="text-sm text-gray-500 mb-2">Sauvegardee hors-ligne — synchronisation auto.</p>
        {ift && (
          <div className="bg-green-50 border border-green-200 rounded-lg px-4 py-3 mb-6 text-center">
            <p className="text-xs text-green-600 font-medium">IFT estime</p>
            <p className="text-2xl font-bold text-green-700">{ift}</p>
          </div>
        )}
        <button onClick={reset} className="bg-green-600 text-white px-6 py-3 rounded-xl font-medium">
          Nouvelle intervention
        </button>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-24">
      {/* Dynamic scanner — SSR disabled, camera only in browser */}
      {showScanner && (
        <BarcodeScannerDynamic onScan={handleScan} onClose={() => setShowScanner(false)} />
      )}

      {/* Progress */}
      <div className="sticky top-14 z-10 bg-white border-b border-gray-100 px-4 py-3">
        <div className="flex items-center gap-2 mb-2">
          {(['parcelle', 'produit', 'details', 'confirm'] as Step[]).map((s, i) => (
            <div key={s} className="flex items-center gap-2 flex-1">
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold transition-colors ${
                step === s ? 'bg-green-600 text-white' :
                (['parcelle','produit','details','confirm'] as Step[]).indexOf(step) > i ? 'bg-green-200 text-green-800' :
                'bg-gray-100 text-gray-400'
              }`}>{i + 1}</div>
              {i < 3 && <div className="flex-1 h-0.5 bg-gray-200" />}
            </div>
          ))}
        </div>
        <p className="text-xs text-gray-500">
          {step === 'parcelle' && 'Selectionner une parcelle'}
          {step === 'produit' && 'Identifier le produit'}
          {step === 'details' && "Details de l'intervention"}
          {step === 'confirm' && 'Confirmer et enregistrer'}
        </p>
      </div>

      <div className="px-4 pt-4 max-w-lg mx-auto">

        {/* Step 1 */}
        {step === 'parcelle' && (
          <div>
            <h2 className="text-lg font-semibold text-gray-800 mb-4">Quelle parcelle ?</h2>
            {parcelles.length === 0 ? (
              <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4 text-sm text-yellow-700">
                Aucune parcelle.{' '}
                <a href="/map" className="underline font-medium">Creez-en une sur la carte.</a>
              </div>
            ) : (
              <div className="space-y-2">
                {parcelles.map(p => (
                  <button key={p.id} onClick={() => { setSelectedParcelle(p); setStep('produit') }}
                    className="w-full text-left bg-white border border-gray-200 rounded-xl px-4 py-3 hover:border-green-400 hover:bg-green-50 transition-colors">
                    <p className="font-medium text-gray-800">{p.nom}</p>
                    <p className="text-sm text-gray-500">{p.culture} — {p.surface_ha} ha</p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Step 2 */}
        {step === 'produit' && (
          <div>
            <button onClick={() => setStep('parcelle')} className="text-sm text-gray-400 mb-4 flex items-center gap-1 cursor-pointer">← Retour</button>
            <h2 className="text-lg font-semibold text-gray-800 mb-1">Quel produit ?</h2>
            <p className="text-sm text-gray-500 mb-4">Parcelle : <span className="font-medium text-gray-700">{selectedParcelle?.nom}</span></p>

            <button onClick={() => { setScanError(null); setShowScanner(true) }}
              className="w-full bg-green-600 text-white rounded-xl py-3 font-medium mb-4 flex items-center justify-center gap-2 cursor-pointer">
              📷 Scanner le code-barres
            </button>

            {scanError && (
              <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-600 mb-3">{scanError}</div>
            )}

            <input
              className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-gray-900 bg-white placeholder:text-gray-400 focus:outline-none focus:border-green-400 mb-2"
              placeholder="🔍 Rechercher par nom ou substance..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />

            <div className="space-y-2">
              {searchResults.map((p: EphyProduit) => (
                <button key={p.amm}
                  onClick={() => { setSelectedProduit(p); setDoseAppliquee(String(p.dose_homologuee)); setStep('details') }}
                  className="w-full text-left bg-white border border-gray-200 rounded-xl px-4 py-3 hover:border-green-400 hover:bg-green-50 transition-colors">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium text-gray-800 text-sm">{p.nom_commercial}</p>
                      <p className="text-xs text-gray-500">{p.substance_active}</p>
                    </div>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium shrink-0 ${
                      p.type_produit === 'herbicide' ? 'bg-yellow-100 text-yellow-700' :
                      p.type_produit === 'fongicide' ? 'bg-blue-100 text-blue-700' :
                      p.type_produit === 'insecticide' ? 'bg-red-100 text-red-700' :
                      'bg-gray-100 text-gray-600'}`}>
                      {p.type_produit}
                    </span>
                  </div>
                  <p className="text-xs text-gray-400 mt-1">AMM {p.amm} · {p.dose_homologuee} {p.unite}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Step 3 */}
        {step === 'details' && selectedProduit && (
          <div>
            <button onClick={() => setStep('produit')} className="text-sm text-gray-400 mb-4 flex items-center gap-1 cursor-pointer">← Retour</button>
            <h2 className="text-lg font-semibold text-gray-800 mb-1">Details</h2>
            <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-3 mb-4">
              <p className="font-semibold text-green-800">{selectedProduit.nom_commercial}</p>
              <p className="text-xs text-green-600">{selectedProduit.substance_active} · AMM {selectedProduit.amm}</p>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Date</label>
                <input type="date" className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-gray-900 bg-white"
                  value={dateIntervention} onChange={e => setDateIntervention(e.target.value)} />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Dose appliquee ({selectedProduit.unite})</label>
                <input type="number" step="0.01"
                  className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-gray-900 bg-white"
                  value={doseAppliquee} onChange={e => setDoseAppliquee(e.target.value)} />
                {parseFloat(doseAppliquee) > selectedProduit.dose_homologuee && (
                  <p className="text-xs text-red-500 mt-1">⚠️ Dose superieure a la dose homologuee ({selectedProduit.dose_homologuee} {selectedProduit.unite})</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Surface traitée (ha)</label>
                <input type="number" step="0.01"
                  className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-gray-900 bg-white"
                  value={surfaceTraitee} onChange={e => setSurfaceTraitee(e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">DAR (jours)</label>
                  <input type="number" className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-gray-900 bg-white"
                    placeholder="ex: 3"
                    value={dar} onChange={e => setDar(e.target.value)} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">DRE (heures)</label>
                  <input type="number" className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-gray-900 bg-white"
                    placeholder="ex: 6"
                    value={dre} onChange={e => setDre(e.target.value)} />
                </div>
              </div>
              {ift && (
                <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-3">
                  <p className="text-xs text-blue-600 font-medium">IFT estime</p>
                  <p className="text-2xl font-bold text-blue-700">{ift}</p>
                  <p className="text-xs text-blue-500 mt-0.5">= ({doseAppliquee} / {selectedProduit.dose_homologuee}) x ({surfaceTraitee} / {selectedParcelle?.surface_ha} ha)</p>
                </div>
              )}
            </div>
            <button onClick={() => setStep('confirm')} disabled={!doseAppliquee || !surfaceTraitee || !dateIntervention}
              className="w-full mt-6 bg-green-600 text-white rounded-xl py-3 font-medium disabled:opacity-50">
              Verifier et confirmer →
            </button>
          </div>
        )}

        {/* Step 4 */}
        {step === 'confirm' && selectedParcelle && selectedProduit && (
          <div>
            <button onClick={() => setStep('details')} className="text-sm text-gray-400 mb-4 flex items-center gap-1">← Modifier</button>
            <h2 className="text-lg font-semibold text-gray-800 mb-4">Recapitulatif</h2>
            <div className="bg-white border border-gray-200 rounded-xl divide-y divide-gray-100 mb-6">
              <Row label="Parcelle" value={`${selectedParcelle.nom} (${selectedParcelle.culture})`} />
              <Row label="Produit" value={selectedProduit.nom_commercial} />
              <Row label="Substance active" value={selectedProduit.substance_active} />
              <Row label="N AMM" value={selectedProduit.amm} />
              <Row label="Date" value={dateIntervention} />
              <Row label="Dose appliquee" value={`${doseAppliquee} ${selectedProduit.unite}`} />
              <Row label="Dose homologuée" value={`${selectedProduit.dose_homologuee} ${selectedProduit.unite}`} />
              <Row label="Surface traitée" value={`${surfaceTraitee} ha`} />
              <Row label="DAR" value={dar ? `${dar} jours` : '—'} />
              <Row label="DRE" value={dre ? `${dre} h` : '—'} />
              {ift && <Row label="IFT estimé" value={ift} highlight />}
            </div>
            <button onClick={handleSave} disabled={saving}
              className="w-full bg-green-600 text-white rounded-xl py-3 font-semibold disabled:opacity-50">
              {saving ? 'Enregistrement...' : "Enregistrer l'intervention"}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

function Row({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="flex justify-between items-center px-4 py-3">
      <span className="text-sm text-gray-500">{label}</span>
      <span className={`text-sm font-medium ${highlight ? 'text-blue-600' : 'text-gray-800'}`}>{value}</span>
    </div>
  )
}