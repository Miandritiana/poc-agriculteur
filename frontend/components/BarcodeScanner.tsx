'use client'

import { useEffect, useRef, useState } from 'react'
import { BrowserMultiFormatReader, BrowserCodeReader } from '@zxing/browser'

// iOS Safari is picky about min constraints — keep it simple
const VIDEO_CONSTRAINTS: MediaTrackConstraints = {
  facingMode: { ideal: 'environment' },
  width:  { ideal: 1280 },
  height: { ideal: 720 },
}

interface BarcodeScannerProps {
  onScan: (code: string) => void
  onClose: () => void
}

let _scanGen = 0

export default function BarcodeScanner({ onScan, onClose }: BarcodeScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const scanControlsRef = useRef<{ stop: () => void } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isSecure, setIsSecure] = useState(true)
  const [ready, setReady] = useState(false)
  const [detected, setDetected] = useState(false)
  const [scannedCode, setScannedCode] = useState<string | null>(null)
  const [manualCode, setManualCode] = useState('')
  const [showManual, setShowManual] = useState(false)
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

    const myGen = ++_scanGen
    const mountId = myGen.toString(16).toUpperCase()
    let rafId: number | null = null
    let isDetected = false
    console.log(`[Scanner #${mountId}] mount — gen=${myGen}`)

    function handleResult(code: string) {
      if (isDetected || myGen !== _scanGen) return
      isDetected = true
      console.log(`[Scanner #${mountId}] ✅ barcode: "${code}"`)
      setScannedCode(code)
      setDetected(true)
      if ('vibrate' in navigator) navigator.vibrate([100, 50, 100])
      setTimeout(() => onScanRef.current(code), 800)
    }

    async function startScanner() {
      if (!videoRef.current) return

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: VIDEO_CONSTRAINTS })
        if (myGen !== _scanGen) { stream.getTracks().forEach(t => t.stop()); return }

        streamRef.current = stream
        videoRef.current.srcObject = stream
        await videoRef.current.play()
        if (myGen !== _scanGen) return

        setReady(true)

        // ── Native BarcodeDetector (Chrome / Android / iOS 17.2+) ───────
        // We verify it actually supports our formats before committing,
        // because iOS Safari may expose the API but fail silently.
        let useNative = false
        if ('BarcodeDetector' in window) {
          try {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const supported: string[] = await (window as any).BarcodeDetector.getSupportedFormats()
            console.log(`[Scanner #${mountId}] BarcodeDetector supported formats:`, supported)
            useNative = supported.includes('ean_13')
          } catch {
            console.log(`[Scanner #${mountId}] BarcodeDetector.getSupportedFormats() failed`)
          }
        }

        if (useNative) {
          console.log(`[Scanner #${mountId}] engine=BarcodeDetector`)
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const detector = new (window as any).BarcodeDetector({
            formats: ['ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e'],
          })
          let nativeAttempts = 0
          async function tickNative() {
            if (myGen !== _scanGen || isDetected || !videoRef.current) return
            try {
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              const results: any[] = await detector.detect(videoRef.current)
              if (results.length > 0) { handleResult(results[0].rawValue as string); return }
              nativeAttempts++
            } catch (err) {
              console.warn(`[Scanner #${mountId}] BarcodeDetector error:`, err)
              nativeAttempts++
            }
            // If native hasn't found anything after ~5s (~30 frames), fall back to ZXing
            if (nativeAttempts > 30) {
              console.log(`[Scanner #${mountId}] BarcodeDetector not detecting — falling back to ZXing`)
              startZXingLoop()
              return
            }
            rafId = requestAnimationFrame(tickNative)
          }
          rafId = requestAnimationFrame(tickNative)
          return
        }

        startZXingLoop()

        function startZXingLoop() {
          // ── ZXing rAF loop (iOS Safari + Firefox) ──────────────────────────
          // Uses decodeFromCanvas which handles RGBA→luminance internally.
          console.log(`[Scanner #${mountId}] engine=ZXing-rAF-canvas`)
          const zxingReader = new BrowserMultiFormatReader()
          const canvas = document.createElement('canvas')
          const SCAN_W = 640
          const ctx = canvas.getContext('2d', { willReadFrequently: true })!
          if (!ctx) return
          let lastScan = 0

          function tickZXing(ts: number) {
            if (myGen !== _scanGen || isDetected || !videoRef.current) return
            // Re-queue FIRST so the video render loop is never starved
            rafId = requestAnimationFrame(tickZXing)
            if (ts - lastScan < 200) return // scan at ~5 fps max
            lastScan = ts
            const vw = videoRef.current.videoWidth
            const vh = videoRef.current.videoHeight
            if (vw === 0 || vh === 0) return // waiting for first frame
            const sw = SCAN_W
            const sh = Math.round(vh * (sw / vw))
            if (canvas.width !== sw) canvas.width = sw
            if (canvas.height !== sh) canvas.height = sh
            ctx.drawImage(videoRef.current, 0, 0, sw, sh)
            try {
              const result = zxingReader.decodeFromCanvas(canvas)
              handleResult(result.getText())
            } catch { /* NotFoundException — normal */ }
          }
          rafId = requestAnimationFrame(tickZXing)
        }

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

    startScanner()

    return () => {
      console.log(`[Scanner #${mountId}] cleanup`)
      _scanGen++
      if (rafId !== null) cancelAnimationFrame(rafId)
      scanControlsRef.current?.stop()
      scanControlsRef.current = null
      streamRef.current?.getTracks().forEach(t => t.stop())
      streamRef.current = null
      BrowserCodeReader.releaseAllStreams()
      if (videoRef.current) videoRef.current.srcObject = null
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []) // Mount once. onScan is accessed via ref.

  function handleManualSubmit() {
    const code = manualCode.trim()
    if (!code) return
    streamRef.current?.getTracks().forEach(t => t.stop())
    onScan(code)
  }

  return (
    <div className="fixed inset-0 bg-black z-100 flex flex-col">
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