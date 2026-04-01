'use client'

import { useEffect, useState } from 'react'
import { computeIFTExploitation, IFTExploitationResult } from '@/lib/ift'
import { seedDevData } from '@/lib/seed-dev'
import { ChevronDown, ChevronRight, RefreshCw, FlaskConical } from 'lucide-react'
import PDFExport from '@/components/PDFExport'

function IFTBadge({ value }: { value: number }) {
  const color =
    value === 0 ? 'bg-gray-100 text-gray-500' :
    value < 0.5 ? 'bg-green-100 text-green-700' :
    value < 1.0 ? 'bg-yellow-100 text-yellow-700' :
    'bg-red-100 text-red-700'
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold ${color}`}>
      IFT {value.toFixed(2)}
    </span>
  )
}

function IFTBar({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.min((value / max) * 100, 100) : 0
  const color = value < 0.5 ? 'bg-green-500' : value < 1.0 ? 'bg-yellow-400' : 'bg-red-500'
  return (
    <div className="w-full bg-gray-100 rounded-full h-2 mt-1">
      <div className={`h-2 rounded-full ${color} transition-all`} style={{ width: `${pct}%` }} />
    </div>
  )
}

export default function IFTPage() {
  const [result, setResult] = useState<IFTExploitationResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())

  const load = async () => {
    setLoading(true)
    try {
      const data = await computeIFTExploitation()
      setResult(data)
    } catch (e) {
      console.error('IFT computation failed', e)
      setResult(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const toggle = (id: string) => {
    setExpanded(prev => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  const maxIFT = result
    ? Math.max(...result.ift_par_parcelle.map(p => p.ift_total), 1)
    : 1

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-gray-400">
        <RefreshCw className="animate-spin mr-2" size={18} /> Calcul IFT…
      </div>
    )
  }

  if (!result || result.ift_par_parcelle.length === 0) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center">
        <p className="text-4xl mb-3">📊</p>
        <p className="text-gray-700 font-medium mb-1">Aucune donnée disponible</p>
        <p className="text-sm text-gray-400 mb-4">
          Enregistrez des parcelles et des interventions pour voir votre IFT.
        </p>
        {process.env.NODE_ENV === 'development' && (
          <button
            onClick={async () => {
              await seedDevData()
              load()
            }}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors"
          >
            <FlaskConical size={15} />
            Charger données de test
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-24">
      {/* Header */}
      <div className="bg-white border-b border-gray-100 px-4 py-4">
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold text-gray-800">Tableau de bord IFT</h1>
            <p className="text-xs text-gray-400">Indice de Fréquence de Traitement</p>
          </div>
          <button onClick={load} className="p-2 text-gray-400 hover:text-gray-600">
            <RefreshCw size={16} />
          </button>
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 pt-4 space-y-4">

        {/* Exploitation summary */}
        <div className="bg-white border border-gray-200 rounded-2xl p-4">
          <p className="text-xs text-gray-400 uppercase tracking-wide mb-3">Exploitation globale</p>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div>
              <p className="text-2xl font-bold text-gray-800">{result.ift_global.toFixed(2)}</p>
              <p className="text-xs text-gray-400">IFT total</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-gray-800">{result.ift_par_parcelle.length}</p>
              <p className="text-xs text-gray-400">Parcelles</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-gray-800">{result.total_interventions}</p>
              <p className="text-xs text-gray-400">Interventions</p>
            </div>
          </div>
          <div className="mt-3 pt-3 border-t border-gray-100 flex justify-between text-sm text-gray-500">
            <span>Surface totale : <strong>{result.surface_totale_ha} ha</strong></span>
          </div>
        </div>

        {/* Export buttons */}
        <PDFExport data={result} />

        {/* IFT formula reminder */}
        <div className="bg-blue-50 border border-blue-100 rounded-xl px-4 py-3 text-xs text-blue-600">
          <strong>Formule IFT :</strong> (dose appliquée ÷ dose homologuée) × (surface traitée ÷ surface totale)
        </div>

        {/* Per-parcelle list */}
        <div className="space-y-2">
          {result.ift_par_parcelle.map(p => (
            <div key={p.parcelle_id} className="bg-white border border-gray-200 rounded-xl overflow-hidden">
              {/* Parcelle header — tap to expand */}
              <button
                onClick={() => toggle(p.parcelle_id)}
                className="w-full flex items-center justify-between px-4 py-3 text-left"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="font-medium text-gray-800 text-sm truncate">{p.parcelle_nom}</span>
                    <IFTBadge value={p.ift_total} />
                  </div>
                  <p className="text-xs text-gray-400">
                    {p.parcelle_culture} · {p.surface_ha} ha · {p.interventions.length} intervention{p.interventions.length !== 1 ? 's' : ''}
                  </p>
                  <IFTBar value={p.ift_total} max={maxIFT} />
                </div>
                <span className="ml-3 text-gray-400 shrink-0">
                  {expanded.has(p.parcelle_id) ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                </span>
              </button>

              {/* Intervention detail list */}
              {expanded.has(p.parcelle_id) && p.interventions.length > 0 && (
                <div className="border-t border-gray-100 divide-y divide-gray-50">
                  {p.interventions.map(itv => (
                    <div key={itv.id} className="px-4 py-2.5 bg-gray-50">
                      <div className="flex justify-between items-start">
                        <div>
                          <p className="text-sm font-medium text-gray-700">{itv.produit_nom}</p>
                          <p className="text-xs text-gray-400">
                            {itv.date_intervention} · AMM {itv.produit_amm}
                          </p>
                          <p className="text-xs text-gray-400 mt-0.5">
                            {itv.dose_appliquee} / {itv.dose_homologuee} × {itv.surface_traitee} ha
                          </p>
                        </div>
                        <IFTBadge value={itv.ift} />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {expanded.has(p.parcelle_id) && p.interventions.length === 0 && (
                <p className="px-4 py-3 text-xs text-gray-400 bg-gray-50 border-t border-gray-100">
                  Aucune intervention enregistrée pour cette parcelle.
                </p>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
