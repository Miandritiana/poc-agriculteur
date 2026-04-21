import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { IFTExploitationResult } from './ift'

/**
 * Generate a "Registre Phytosanitaire" PDF.
 * This document is required for PAC controls in France.
 */
export function generatePhytoRegister(data: IFTExploitationResult) {
  const doc = new jsPDF()
  const now = new Date().toLocaleDateString('fr-FR')

  // Header
  doc.setFontSize(18)
  doc.text('Registre Phytosanitaire', 14, 22)
  doc.setFontSize(10)
  doc.setTextColor(100)
  doc.text(`Exploitation : ${data.exploitation_id}`, 14, 30)
  doc.text(`Date de génération : ${now}`, 14, 35)
  doc.text(`IFT Global : ${data.ift_global}`, 14, 40)

  let finalY = 45

  data.ift_par_parcelle.forEach((parcelle, index) => {
    // New page if needed (simplified check)
    if (finalY > 240 && index < data.ift_par_parcelle.length - 1) {
      doc.addPage()
      finalY = 20
    }

    doc.setFontSize(12)
    doc.setTextColor(0)
    doc.text(`Parcelle : ${parcelle.parcelle_nom} (${parcelle.parcelle_culture}) — Area: ${parcelle.surface_ha} ha`, 14, finalY + 10)
    doc.setFontSize(10)
    doc.text(`IFT Parcelle : ${parcelle.ift_total}`, 14, finalY + 15)

    const tableData = parcelle.interventions.map(itv => [
      itv.date_intervention,
      itv.produit_nom,
      itv.produit_amm,
      `${itv.dose_appliquee} / ${itv.dose_homologuee}`,
      `${itv.surface_traitee} ha`,
      itv.dar?.toString() || '—',
      itv.dre?.toString() || '—',
      itv.ift.toString()
    ])

    autoTable(doc, {
      startY: finalY + 20,
      head: [['Date', 'Produit', 'AMM', 'Dose (App/Hom)', 'Surface', 'DAR', 'DRE', 'IFT']],
      body: tableData,
      theme: 'striped',
      headStyles: { fillColor: [22, 163, 74] }, // Green-600
      margin: { left: 14, right: 14 },
    })

    finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10
  })

  // Footer on each page (optional, skipped for brevity in POC)
  
  doc.save(`Registre_Phyto_${data.exploitation_id}_${now}.pdf`)
}

/**
 * Generate a simplified IFT Report PDF.
 */
export function generateIFTReport(data: IFTExploitationResult) {
  const doc = new jsPDF()
  const now = new Date().toLocaleDateString('fr-FR')

  doc.setFontSize(18)
  doc.text('Rapport IFT Pro', 14, 22)
  doc.setFontSize(10)
  doc.text(`Exploitation : ${data.exploitation_id}`, 14, 30)
  doc.text(`Date : ${now}`, 14, 35)

  doc.setFontSize(14)
  doc.text(`Indice de Fréquence de Traitement (IFT) GLOBAL : ${data.ift_global}`, 14, 50)

  const summaryData = data.ift_par_parcelle.map(p => [
    p.parcelle_nom,
    p.parcelle_culture,
    `${p.surface_ha} ha`,
    p.interventions.length.toString(),
    p.ift_total.toString()
  ])

  autoTable(doc, {
    startY: 60,
    head: [['Parcelle', 'Culture', 'Surface', 'Interventions', 'IFT']],
    body: summaryData,
    headStyles: { fillColor: [59, 130, 246] }, // Blue-500
  })

  doc.save(`Rapport_IFT_${data.exploitation_id}_${now}.pdf`)
}
