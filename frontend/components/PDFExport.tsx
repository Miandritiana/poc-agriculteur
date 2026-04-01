'use client'

import { IFTExploitationResult } from '@/lib/ift'
import { generatePhytoRegister, generateIFTReport } from '@/lib/pdf-generator'
import { useState } from 'react'

interface PDFExportProps {
  data: IFTExploitationResult
}

export default function PDFExport({ data }: PDFExportProps) {
  const [loading, setLoading] = useState(false)

  const handleExportRegister = async () => {
    setLoading(true)
    try {
      generatePhytoRegister(data)
    } finally {
      setLoading(false)
    }
  }

  const handleExportReport = async () => {
    setLoading(true)
    try {
      generateIFTReport(data)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col gap-3 p-4 bg-white border border-gray-200 rounded-xl shadow-sm">
      <h3 className="text-sm font-semibold text-gray-700">Exporter les documents</h3>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <button
          onClick={handleExportRegister}
          disabled={loading}
          className="flex items-center justify-center gap-2 px-4 py-3 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 transition-colors disabled:opacity-50"
        >
          📄 Registre Phytosanitaire (PDF)
        </button>
        <button
          onClick={handleExportReport}
          disabled={loading}
          className="flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors disabled:opacity-50"
        >
          📊 Rapport IFT Annuel (PDF)
        </button>
      </div>
      <p className="text-[10px] text-gray-400">
        Génération PDF côté client — fonctionne hors connexion.
      </p>
    </div>
  )
}
