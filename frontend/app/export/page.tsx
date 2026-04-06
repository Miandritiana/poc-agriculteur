'use client'

import { useState } from 'react'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { computeIFTExploitation, IFTExploitationResult } from '@/lib/ift'
import { FileText, BarChart2, Download, Loader2 } from 'lucide-react'

async function generateRegistrePDF(result: IFTExploitationResult) {

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const today = new Date().toLocaleDateString('fr-FR')

  // ── Header ─────────────────────────────────────────────────────────────
  doc.setFillColor(22, 163, 74) // green-600
  doc.rect(0, 0, 297, 18, 'F')
  doc.setFontSize(13)
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.text('REGISTRE PHYTOSANITAIRE', 14, 11)
  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  doc.text(`Exploitation : poc-exploit  |  Généré le ${today}`, 148, 11, { align: 'center' })

  // ── Table ──────────────────────────────────────────────────────────────
  const rows: string[][] = []
  for (const parcelle of result.ift_par_parcelle) {
    for (const itv of parcelle.interventions) {
      rows.push([
        itv.date_intervention ?? '—',
        parcelle.parcelle_nom ?? '—',
        parcelle.parcelle_culture ?? '—',
        itv.produit_nom ?? '—',
        itv.produit_amm ?? '—',
        itv.dose_homologuee != null ? String(itv.dose_homologuee) : '—',
        itv.dose_appliquee != null ? String(itv.dose_appliquee) : '—',
        itv.surface_traitee != null ? `${itv.surface_traitee} ha` : '—',
        itv.dar != null ? `${itv.dar} j` : '—',
        itv.dre != null ? `${itv.dre} h` : '—',
        itv.ift != null ? itv.ift.toFixed(3) : '—',
      ])
    }
  }

  autoTable(doc, {
    startY: 22,
    head: [[
      'Date', 'Parcelle', 'Culture', 'Produit', 'N° AMM',
      'Dose h.', 'Dose a.', 'Surface', 'DAR', 'DRE', 'IFT'
    ]],
    body: rows,
    headStyles: { fillColor: [21, 128, 61], fontSize: 8, fontStyle: 'bold' },
    bodyStyles: { fontSize: 7.5 },
    alternateRowStyles: { fillColor: [240, 253, 244] },
    margin: { left: 14, right: 14 },
    styles: { overflow: 'linebreak', cellPadding: 2 },
  })

  // ── Footer ─────────────────────────────────────────────────────────────
  const pageCount = (doc as unknown as { internal: { getNumberOfPages: () => number } }).internal.getNumberOfPages()
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i)
    doc.setFontSize(7)
    doc.setTextColor(150)
    doc.text(
      `Page ${i} / ${pageCount}  —  FieldLog Pro  —  Registre phytosanitaire`,
      148, 205, { align: 'center' }
    )
  }

  doc.save(`registre-phytosanitaire-${today.replace(/\//g, '-')}.pdf`)
}

async function generateRapportIFT(result: IFTExploitationResult) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const today = new Date().toLocaleDateString('fr-FR')

  // ── Header ─────────────────────────────────────────────────────────────
  doc.setFillColor(22, 163, 74)
  doc.rect(0, 0, 210, 20, 'F')
  doc.setFontSize(14)
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.text('RAPPORT IFT', 14, 13)
  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  doc.text(`Généré le ${today}`, 196, 13, { align: 'right' })

  // ── Exploitation summary ────────────────────────────────────────────────
  doc.setFontSize(10)
  doc.setTextColor(30, 30, 30)
  doc.setFont('helvetica', 'bold')
  doc.text('Résumé exploitation', 14, 30)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.text(`IFT global : ${result.ift_global.toFixed(3)}`, 14, 37)
  doc.text(`Parcelles : ${result.ift_par_parcelle.length}`, 14, 43)
  doc.text(`Interventions totales : ${result.total_interventions}`, 14, 49)
  doc.text(`Surface totale : ${result.surface_totale_ha} ha`, 14, 55)

  // ── IFT par parcelle ───────────────────────────────────────────────────
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.text('IFT par parcelle', 14, 65)

  autoTable(doc, {
    startY: 69,
    head: [['Parcelle', 'Culture', 'Surface (ha)', 'Nb interventions', 'IFT total']],
    body: result.ift_par_parcelle.map(p => [
      p.parcelle_nom,
      p.parcelle_culture,
      String(p.surface_ha),
      String(p.interventions.length),
      p.ift_total.toFixed(3),
    ]),
    headStyles: { fillColor: [21, 128, 61], fontSize: 9, fontStyle: 'bold' },
    bodyStyles: { fontSize: 9 },
    alternateRowStyles: { fillColor: [240, 253, 244] },
    margin: { left: 14, right: 14 },
    didParseCell: (data) => {
      if (data.column.index === 4 && data.section === 'body') {
        const val = parseFloat(data.cell.text[0])
        if (val >= 1.0) data.cell.styles.textColor = [220, 38, 38]
        else if (val >= 0.5) data.cell.styles.textColor = [161, 98, 7]
        else if (val > 0) data.cell.styles.textColor = [21, 128, 61]
      }
    },
  })

  // ── IFT formula ────────────────────────────────────────────────────────
  const finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8
  doc.setFontSize(7.5)
  doc.setTextColor(100)
  doc.setFont('helvetica', 'italic')
  doc.text(
    'Formule : IFT = (dose appliquée ÷ dose homologuée) × (surface traitée ÷ surface parcelle)',
    14, finalY
  )

  // ── Footer ─────────────────────────────────────────────────────────────
  doc.setFontSize(7)
  doc.setTextColor(150)
  doc.setFont('helvetica', 'normal')
  doc.text(
    `FieldLog Pro — Rapport IFT — ${today}`,
    105, 290, { align: 'center' }
  )

  doc.save(`rapport-ift-${today.replace(/\//g, '-')}.pdf`)
}

export default function ExportPage() {
  const [loadingRegistre, setLoadingRegistre] = useState(false)
  const [loadingIFT, setLoadingIFT] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleRegistre = async () => {
    setLoadingRegistre(true)
    setError(null)
    try {
      const result = await computeIFTExploitation()
      if (result.total_interventions === 0) {
        setError('Aucune intervention enregistrée. Ajoutez des interventions avant d\'exporter.')
        return
      }
      await generateRegistrePDF(result)
    } catch (e) {
      console.error(e)
      setError('Erreur lors de la génération du PDF.')
    } finally {
      setLoadingRegistre(false)
    }
  }

  const handleIFT = async () => {
    setLoadingIFT(true)
    setError(null)
    try {
      const result = await computeIFTExploitation()
      if (result.ift_par_parcelle.length === 0) {
        setError('Aucune parcelle enregistrée. Ajoutez des parcelles avant d\'exporter.')
        return
      }
      await generateRapportIFT(result)
    } catch (e) {
      console.error(e)
      setError('Erreur lors de la génération du PDF.')
    } finally {
      setLoadingIFT(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-24">
      <div className="bg-white border-b border-gray-100 px-4 py-4">
        <div className="max-w-lg mx-auto">
          <h1 className="text-lg font-bold text-gray-800">Export</h1>
          <p className="text-xs text-gray-400">Génération PDF hors-ligne</p>
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 pt-6 space-y-4">

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-600">
            {error}
          </div>
        )}

        {/* Registre phytosanitaire */}
        <div className="bg-white border border-gray-200 rounded-2xl p-5">
          <div className="flex items-start gap-3 mb-3">
            <div className="p-2 bg-green-100 rounded-xl">
              <FileText size={20} className="text-green-700" />
            </div>
            <div>
              <h2 className="font-semibold text-gray-800">Registre phytosanitaire</h2>
              <p className="text-xs text-gray-400 mt-0.5">
                Toutes les interventions au format réglementaire PAC — tableau détaillé par date, parcelle, produit, dose, surface.
              </p>
            </div>
          </div>
          <button
            onClick={handleRegistre}
            disabled={loadingRegistre}
            className="w-full flex items-center justify-center gap-2 bg-green-600 text-white py-2.5 rounded-xl font-medium text-sm disabled:opacity-60"
          >
            {loadingRegistre
              ? <><Loader2 size={16} className="animate-spin" /> Génération…</>
              : <><Download size={16} /> Télécharger le registre (PDF)</>
            }
          </button>
        </div>

        {/* Rapport IFT */}
        <div className="bg-white border border-gray-200 rounded-2xl p-5">
          <div className="flex items-start gap-3 mb-3">
            <div className="p-2 bg-blue-100 rounded-xl">
              <BarChart2 size={20} className="text-blue-700" />
            </div>
            <div>
              <h2 className="font-semibold text-gray-800">Rapport IFT</h2>
              <p className="text-xs text-gray-400 mt-0.5">
                Synthèse de l&apos;Indice de Fréquence de Traitement par parcelle et pour l&apos;ensemble de l&apos;exploitation.
              </p>
            </div>
          </div>
          <button
            onClick={handleIFT}
            disabled={loadingIFT}
            className="w-full flex items-center justify-center gap-2 bg-blue-600 text-white py-2.5 rounded-xl font-medium text-sm disabled:opacity-60"
          >
            {loadingIFT
              ? <><Loader2 size={16} className="animate-spin" /> Génération…</>
              : <><Download size={16} /> Télécharger le rapport IFT (PDF)</>
            }
          </button>
        </div>

        {/* Info */}
        {/* <div className="bg-gray-100 rounded-xl px-4 py-3 text-xs text-gray-500">
          Les PDF sont générés directement sur votre appareil — <strong>fonctionne hors connexion</strong>. Aucune donnée n&apos;est envoyée à un serveur.
        </div> */}
      </div>
    </div>
  )
}
