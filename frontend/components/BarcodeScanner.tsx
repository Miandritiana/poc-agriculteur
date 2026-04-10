'use client'

import { useEffect, useRef, useState } from 'react'
import { BrowserCodeReader, BrowserMultiFormatReader, IScannerControls } from '@zxing/browser'
import { NotFoundException } from '@zxing/library'

interface BarcodeScannerProps {
  onScan: (code: string) => void
  onClose: () => void
}

// ── Module-level generation counter ──────────────────────────────────────────
// Survives React StrictMode's unmount/remount. Each new effect run gets a
// unique generation; any in-flight async work from a previous generation
// checks this before touching the DOM and bails out if it's stale.
// Combined with reactStrictMode:false in next.config.ts this eliminates the
// AbortError completely. The counter is the safety net for fast open/close.
let _scanGen = 0

export default function BarcodeScanner({ onScan, onClose }: BarcodeScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [isSecure, setIsSecure] = useState(true)
  const [ready, setReady] = useState(false)
  const [detected, setDetected] = useState(false)
  const [scannedCode, setScannedCode] = useState<string | null>(null)
  const [manualCode, setManualCode] = useState('')
  const [showManual, setShowManual] = useState(false)
  const controlsRef = useRef<IScannerControls | null>(null)
  const onScanRef = useRef(onScan)
  useEffect(() => { onScanRef.current = onScan }, [onScan])

  useEffect(() => {
    const secure =
      window.isSecureContext ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1'
    setIsSecure(secure)

    if (!secure) {
      setError('Le navigateur bloque la caméra sur les connexions non-sécurisées (HTTP). Utilisez HTTPS ou testez sur localhost.')
      return
    }

    // Claim a generation slot. Any previous in-flight start() with a different
    // generation will see the mismatch and stop itself before touching the video.
    const myGen = ++_scanGen
    const mountId = myGen.toString(16).toUpperCase()
    let isDetected = false
    console.log(`[Scanner #${mountId}] mount — gen=${myGen}`)

    const codeReader = new BrowserMultiFormatReader()

    async function start() {
      try {
        if (!videoRef.current) { console.warn(`[Scanner #${mountId}] no videoRef`); return }

        console.log(`[Scanner #${mountId}] calling decodeFromConstraints…`)

        // Let ZXing own the entire video lifecycle: getUserMedia → srcObject → play().
        // We must NOT touch srcObject ourselves — any pre-assignment causes a second
        // concurrent play() call that triggers "AbortError: interrupted by new load".
        const controls = await codeReader.decodeFromConstraints(
          { video: { facingMode: { ideal: 'environment' } } },
          videoRef.current,
          (result, err) => {
            if (myGen !== _scanGen) return
            if (result && !isDetected) {
              isDetected = true
              const code = result.getText()
              console.log(`[Scanner #${mountId}] ✅ barcode: "${code}"`)
              setScannedCode(code)
              setDetected(true)
              if ('vibrate' in navigator) navigator.vibrate([100, 50, 100])
              controlsRef.current?.stop()
              setTimeout(() => onScanRef.current(code), 800)
            }
            if (err && !(err instanceof NotFoundException) && (err as Error).name !== 'NotFoundException') {
              console.debug(`[Scanner #${mountId}] ZXing:`, (err as Error).name)
            }
          }
        )

        if (myGen !== _scanGen) {
          console.log(`[Scanner #${mountId}] stale after decode resolved — stopping`)
          controls.stop()
          return
        }

        controlsRef.current = controls
        console.log(`[Scanner #${mountId}] ✅ ZXing active — scanning`)

      } catch (e: unknown) {
        if (myGen !== _scanGen) return
        const err = e as Error
        console.error(`[Scanner #${mountId}] ❌ [${err.name}]:`, err.message)
        if (err.name === 'NotAllowedError') setError("Caméra bloquée : veuillez autoriser l'accès dans les paramètres du navigateur ou du site.")
        else if (err.name === 'NotFoundError') setError('Aucune caméra trouvée sur cet appareil.')
        else if (err.name === 'NotReadableError') setError('La caméra est déjà utilisée par une autre application.')
        else setError(`Erreur d'initialisation : ${err.message || 'inconnue'}`)
      }
    }

    start()

    return () => {
      console.log(`[Scanner #${mountId}] cleanup`)
      _scanGen++
      controlsRef.current?.stop()
      controlsRef.current = null
      BrowserCodeReader.releaseAllStreams()
      if (videoRef.current) videoRef.current.srcObject = null
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []) // Mount once. onScan is accessed via ref.

  function handleManualSubmit() {
    const code = manualCode.trim()
    if (!code) return
    controlsRef.current?.stop()
    onScan(code)
  }

  return (
    <div className="fixed inset-0 bg-black z-[100] flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-black/80 shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-white font-medium text-sm">Scanner le code-barres AMM</span>
          {/* Camera ready indicator — green dot once stream is playing */}
          {!error && (
            <span
              className={`inline-block w-2 h-2 rounded-full transition-colors duration-500 ${
                ready ? 'bg-green-400 shadow-[0_0_6px_#4ade80]' : 'bg-yellow-400 animate-pulse'
              }`}
              title={ready ? 'Caméra prête' : 'Initialisation…'}
            />
          )}
        </div>
        <button onClick={onClose} className="text-white text-xl px-2">✕</button>
      </div>

      <div className="relative flex-1 overflow-hidden bg-gray-900">
        {/* Video — onPlaying fires once the first frame is rendering */}
        <video
          ref={videoRef}
          className="absolute inset-0 w-full h-full object-cover"
          playsInline
          muted
          onPlaying={() => setReady(true)}
        />

        {/* Scanning overlay — only shown when ready and nothing detected */}
        {!error && ready && !detected && !showManual && (
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            {/* Darkened surround */}
            <div className="absolute inset-0 bg-black/40" />

            {/* Viewfinder frame */}
            <div className="relative z-10 w-72 h-36">
              {/* Corner brackets */}
              <span className="absolute top-0 left-0 w-7 h-7 border-t-4 border-l-4 border-green-400 rounded-tl-md" />
              <span className="absolute top-0 right-0 w-7 h-7 border-t-4 border-r-4 border-green-400 rounded-tr-md" />
              <span className="absolute bottom-0 left-0 w-7 h-7 border-b-4 border-l-4 border-green-400 rounded-bl-md" />
              <span className="absolute bottom-0 right-0 w-7 h-7 border-b-4 border-r-4 border-green-400 rounded-br-md" />

              {/* Moving scan line */}
              <div
                className="absolute left-2 right-2 h-0.5 bg-green-400 rounded shadow-[0_0_8px_#4ade80]"
                style={{ animation: 'scanline 2s ease-in-out infinite' }}
              />
            </div>

            <p className="mt-5 text-white text-xs font-semibold bg-black/60 px-4 py-1.5 rounded-full uppercase tracking-widest z-10">
              Viser le code-barres
            </p>
          </div>
        )}

        {/* Initializing overlay — shown while camera is not yet playing */}
        {!error && !ready && !showManual && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/70 z-10">
            <div className="w-10 h-10 border-4 border-white/20 border-t-white rounded-full animate-spin mb-4" />
            <p className="text-white text-sm font-medium">Initialisation de la caméra…</p>
          </div>
        )}

        {/* Manual entry button — floating, visible once ready */}
        {!error && !detected && !showManual && ready && (
          <button
            onClick={() => setShowManual(true)}
            className="absolute bottom-8 left-1/2 -translate-x-1/2 bg-white/20 border border-white/40 text-white px-5 py-2.5 rounded-xl text-sm font-medium backdrop-blur-sm pointer-events-auto z-20"
          >
            Saisir le numéro AMM manuellement
          </button>
        )}

        {/* Detection success overlay */}
        {detected && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/70 z-20">
            <div className="w-20 h-20 bg-green-500 rounded-full flex items-center justify-center mb-4 shadow-[0_0_40px_#22c55e]">
              <svg className="w-10 h-10 text-white" fill="none" stroke="currentColor" strokeWidth={3} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <p className="text-white font-bold text-lg mb-1">Code détecté !</p>
            <p className="text-green-300 font-mono text-sm bg-black/50 px-4 py-1.5 rounded-lg">{scannedCode}</p>
          </div>
        )}

        {/* Error overlay */}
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

        {/* Manual entry overlay */}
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

      {/* Keyframes for the moving scan line — injected inline to avoid globals */}
      <style>{`
        @keyframes scanline {
          0%   { top: 8px;  opacity: 1; }
          50%  { top: calc(100% - 8px); opacity: 1; }
          100% { top: 8px;  opacity: 1; }
        }
      `}</style>
    </div>
  )
}