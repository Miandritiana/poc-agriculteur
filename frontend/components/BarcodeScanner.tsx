'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import type { BrowserMultiFormatReader } from '@zxing/library'

interface BarcodeScannerProps {
  onScan: (code: string) => void
  onClose: () => void
}

export default function BarcodeScanner({ onScan, onClose }: BarcodeScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const activeRef = useRef(true)
  const [error, setError] = useState<string | null>(null)
  const [detected, setDetected] = useState(false)
  const [manualCode, setManualCode] = useState('')
  const [showManual, setShowManual] = useState(false)

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach(t => t.stop())
    streamRef.current = null
  }, [])

  const decode = useCallback(async (reader: BrowserMultiFormatReader) => {
    if (!activeRef.current || !videoRef.current) return
    try {
      const result = await reader.decodeFromVideoElement(videoRef.current)
      if (result && activeRef.current) {
        setDetected(true)
        stopStream()
        setTimeout(() => onScan(result.getText()), 400)
      }
    } catch {
      if (activeRef.current) setTimeout(() => decode(reader), 200)
    }
  }, [onScan, stopStream])

  const startScanner = useCallback(async () => {
    try {
      const { BrowserMultiFormatReader } = await import('@zxing/library')
      const reader = new BrowserMultiFormatReader()

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      })

      if (!activeRef.current) { stream.getTracks().forEach(t => t.stop()); return }
      streamRef.current = stream

      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await new Promise<void>(resolve => {
          if (!videoRef.current) return resolve()
          videoRef.current.onloadedmetadata = () => resolve()
        })
        if (!activeRef.current) return
        await videoRef.current.play().catch(() => {})
      }

      decode(reader)
    } catch (e) {
      if (!activeRef.current) return
      const err = e as Error
      if (err.name === 'NotAllowedError') setError('Accès caméra refusé. Autorisez-la dans votre navigateur.')
      else if (err.name === 'NotFoundError') setError('Aucune caméra détectée.')
      else setError(`Erreur caméra: ${err.message || 'inconnue'}`)
    }
  }, [decode])

  useEffect(() => {
    activeRef.current = true
    startScanner()
    return () => {
      activeRef.current = false
      stopStream()
    }
  }, [startScanner, stopStream])

  function handleManualSubmit() {
    const code = manualCode.trim()
    if (!code) return
    stopStream()
    onScan(code)
  }

  return (
    <div className="fixed inset-0 bg-black z-50 flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-black/80 shrink-0">
        <span className="text-white font-medium text-sm">Scanner le code-barres AMM</span>
        <button onClick={() => { stopStream(); onClose() }} className="text-white text-xl px-2">✕</button>
      </div>

      {/* Camera */}
      <div className="relative flex-1 overflow-hidden">
        <video ref={videoRef} className="w-full h-full object-cover" playsInline muted />

        {/* Overlay */}
        {!error && !detected && !showManual && (
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <div className="absolute inset-0 bg-black/50" />
            {/* Scan window — cut out of overlay */}
            <div className="relative z-10 w-72 h-36 bg-transparent">
              <span className="absolute top-0 left-0 w-8 h-8 border-t-4 border-l-4 border-green-400" />
              <span className="absolute top-0 right-0 w-8 h-8 border-t-4 border-r-4 border-green-400" />
              <span className="absolute bottom-0 left-0 w-8 h-8 border-b-4 border-l-4 border-green-400" />
              <span className="absolute bottom-0 right-0 w-8 h-8 border-b-4 border-r-4 border-green-400" />
              <div className="absolute left-0 right-0 h-0.5 bg-green-400 top-1/2 animate-pulse" />
            </div>
            <p className="relative z-10 mt-4 text-white text-xs text-center px-8">
              Placez le <span className="text-green-400 font-semibold">code-barres</span> dans le cadre
            </p>
            <p className="relative z-10 mt-1 text-gray-400 text-xs text-center px-8">
              ⚠️ Le scanner lit les <span className="text-white">barres noires et blanches</span>, pas du texte
            </p>
          </div>
        )}

        {detected && (
          <div className="absolute inset-0 bg-green-500/30 flex items-center justify-center">
            <div className="bg-green-600 text-white px-6 py-3 rounded-xl text-base font-semibold">✅ Code détecté !</div>
          </div>
        )}

        {error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center px-8 bg-black/70">
            <p className="text-red-400 text-center mb-6 text-sm">{error}</p>
            <button onClick={() => setShowManual(true)} className="bg-green-600 text-white px-6 py-2 rounded-lg text-sm font-medium mb-3">
              Saisir le numéro AMM
            </button>
            <button onClick={onClose} className="bg-white/20 text-white px-6 py-2 rounded-lg text-sm">Fermer</button>
          </div>
        )}

        {/* Manual input panel */}
        {showManual && (
          <div className="absolute inset-0 bg-black/90 flex flex-col items-center justify-center px-8">
            <p className="text-white font-medium mb-2">Numéro AMM du produit</p>
            <p className="text-gray-400 text-xs text-center mb-4">
              Trouvez-le sur l&apos;étiquette du produit (ex: 2090076)
            </p>
            <input
              type="text"
              inputMode="numeric"
              placeholder="Ex: 2090076"
              value={manualCode}
              onChange={e => setManualCode(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleManualSubmit()}
              autoFocus
              className="w-full bg-white text-gray-900 rounded-xl px-4 py-3 text-lg text-center font-mono mb-4 focus:outline-none focus:ring-2 focus:ring-green-400"
            />
            <button
              onClick={handleManualSubmit}
              disabled={!manualCode.trim()}
              className="w-full bg-green-600 text-white rounded-xl py-3 font-medium disabled:opacity-50 mb-3"
            >
              Rechercher ce produit
            </button>
            <button onClick={() => setShowManual(false)} className="text-gray-400 text-sm">
              ← Retour à la caméra
            </button>
          </div>
        )}
      </div>

      {/* Footer */}
      {!showManual && !error && !detected && (
        <div className="bg-black/80 px-4 py-3 text-center shrink-0">
          <p className="text-gray-400 text-xs mb-1">Pas de code-barres sur le flacon ?</p>
          <button onClick={() => setShowManual(true)} className="text-green-400 text-sm underline">
            Saisir le numéro AMM manuellement
          </button>
        </div>
      )}
    </div>
  )
}