'use client'

import { useEffect, useRef, useState } from 'react'
import { BrowserMultiFormatReader, IScannerControls } from '@zxing/browser'
import { NotFoundException } from '@zxing/library'

interface BarcodeScannerProps {
  onScan: (code: string) => void
  onClose: () => void
}

export default function BarcodeScanner({ onScan, onClose }: BarcodeScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [isSecure, setIsSecure] = useState(true)
  const [detected, setDetected] = useState(false)
  const [manualCode, setManualCode] = useState('')
  const [showManual, setShowManual] = useState(false)
  const controlsRef = useRef<IScannerControls | null>(null)

  useEffect(() => {
    // Check if we are on a secure origin (localhost or HTTPS)
    const secure = window.isSecureContext || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    setIsSecure(secure)

    if (!secure) {
      setError("Le navigateur bloque la caméra sur les connexions non-sécurisées (HTTP). Utilisez HTTPS ou testez sur localhost.")
      return
    }

    const codeReader = new BrowserMultiFormatReader()

    async function start() {
      try {
        if (!videoRef.current) return

        console.log('[Scanner] starting decode...')
        // Use facingMode: environment for back camera
        const controls = await codeReader.decodeFromConstraints(
          { video: { facingMode: { ideal: 'environment' } } },
          videoRef.current,
          (result, err) => {
            if (result && !detected) {
              setDetected(true)
              
              // Feedback: Vibration
              if ('vibrate' in navigator) navigator.vibrate(200)
              
              controlsRef.current?.stop()
              setTimeout(() => onScan(result.getText()), 500)
            }
            if (err && !(err instanceof NotFoundException)) {
              // We don't log every 'not found' exception as it's common during scanning
              if (err.name !== 'NotFoundException') {
                console.debug('ZXing debug:', err)
              }
            }
          }
        )
        controlsRef.current = controls

        // Workaround for AbortError: play() request interrupted
        try {
          if (videoRef.current && videoRef.current.paused) {
            await videoRef.current.play()
          }
        } catch (playError: any) {
          if (playError.name !== 'AbortError') {
            console.warn('Video play error:', playError)
          }
        }

      } catch (e: unknown) {
        const error = e as Error
        console.error('Scanner init error:', error)
        if (error.name === 'NotAllowedError') {
          setError('Caméra bloquée : veuillez autoriser l\'accès dans les paramètres du navigateur ou du site.')
        } else if (error.name === 'NotFoundError') {
          setError('Aucune caméra trouvée sur cet appareil.')
        } else if (error.name === 'NotReadableError') {
          setError('La caméra est déjà utilisée par une autre application.')
        } else {
          setError(`Erreur d'initialisation : ${error.message || 'inconnue'}`)
        }
      }
    }

    start()

    return () => {
      if (controlsRef.current) {
        controlsRef.current.stop()
      }
    }
  }, [onScan, detected])

  function handleManualSubmit() {
    const code = manualCode.trim()
    if (!code) return
    if (controlsRef.current) controlsRef.current.stop()
    onScan(code)
  }

  return (
    <div className="fixed inset-0 bg-black z-[100] flex flex-col">
      <div className="flex items-center justify-between px-4 py-3 bg-black/80 shrink-0">
        <span className="text-white font-medium text-sm">Scanner le code-barres AMM</span>
        <button onClick={onClose} className="text-white text-xl px-2">✕</button>
      </div>

      <div className="relative flex-1 overflow-hidden bg-gray-900">
        <video
          ref={videoRef}
          className="absolute inset-0 w-full h-full object-cover"
          playsInline
          muted
        />

        {!error && !detected && !showManual && (
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <div className="absolute inset-0 bg-black/40 pointer-events-none" />
            <div className="relative z-10 w-72 h-36 border-2 border-dashed border-white/30 rounded-lg pointer-events-none">
              <div className="absolute left-0 right-0 h-0.5 bg-green-400 top-1/2 animate-pulse" />
              <span className="absolute top-0 left-0 w-6 h-6 border-t-4 border-l-4 border-green-400 rounded-tl-md" />
              <span className="absolute top-0 right-0 w-6 h-6 border-t-4 border-r-4 border-green-400 rounded-tr-md" />
              <span className="absolute bottom-0 left-0 w-6 h-6 border-b-4 border-l-4 border-green-400 rounded-bl-md" />
              <span className="absolute bottom-0 right-0 w-6 h-6 border-b-4 border-r-4 border-green-400 rounded-br-md" />
            </div>
            <p className="mt-6 text-white text-xs font-medium bg-black/50 px-3 py-1 rounded-full uppercase tracking-wider pointer-events-none">
              {isSecure ? 'Viser le code-barres' : 'Sécurité requise'}
            </p>
            {/* Always-visible manual entry button */}
            <button
              onClick={() => setShowManual(true)}
              className="absolute bottom-8 left-1/2 -translate-x-1/2 bg-white/20 border border-white/40 text-white px-5 py-2.5 rounded-xl text-sm font-medium backdrop-blur-sm"
            >
              Saisir le numéro AMM manuellement
            </button>
          </div>
        )}

        {error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center px-8 bg-black/90 z-20">
            <div className="w-16 h-16 bg-red-500/20 rounded-full flex items-center justify-center mb-4">
              <span className="text-red-500 text-3xl">⚠️</span>
            </div>
            <p className="text-white text-center mb-6 text-sm font-medium leading-relaxed">{error}</p>
            {!isSecure && (
              <div className="bg-white/10 p-4 rounded-xl mb-6 text-xs text-gray-300">
                <p className="mb-2">Pour tester sur mobile :</p>
                <ul className="list-disc list-inside space-y-1">
                  <li>Utilisez <strong>ngrok</strong> pour HTTPS</li>
                  <li>OU testez sur <strong>localhost:3000</strong></li>
                </ul>
              </div>
            )}
            <button onClick={() => setShowManual(true)} className="w-full bg-green-600 text-white px-6 py-3 rounded-xl text-sm font-bold mb-3 shadow-lg">
              Saisir le numéro AMM
            </button>
            <button onClick={onClose} className="text-gray-400 text-sm">Fermer</button>
          </div>
        )}

        {showManual && (
          <div className="absolute inset-0 bg-black/95 flex flex-col items-center justify-center px-8 z-30">
            <h2 className="text-white font-bold text-lg mb-2">Numéro AMM</h2>
            <input
              type="text"
              inputMode="numeric"
              placeholder="Ex: 2090076"
              value={manualCode}
              onChange={e => setManualCode(e.target.value)}
              className="w-full bg-white text-black rounded-xl px-4 py-4 text-xl text-center font-mono mb-4 focus:ring-2 focus:ring-green-400 outline-none"
              autoFocus
            />
            <button onClick={handleManualSubmit} className="w-full bg-green-600 text-white py-4 rounded-xl font-bold shadow-lg">Valider</button>
            <button onClick={() => setShowManual(false)} className="mt-6 text-gray-400 underline uppercase text-xs tracking-widest">Retour caméra</button>
          </div>
        )}
      </div>
    </div>
  )
}