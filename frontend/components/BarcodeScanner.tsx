'use client'

import { useEffect, useRef, useState } from 'react'

// iOS Safari is picky about min constraints — keep it simple
const VIDEO_CONSTRAINTS: MediaTrackConstraints = {
  facingMode: { ideal: 'environment' },
  width:  { ideal: 1280 },
  height: { ideal: 720 },
}

const BARCODE_FORMATS = ['ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e']

interface BarcodeScannerProps {
  onScan: (code: string) => void
  onClose: () => void
}

// Module-level generation counter: each mount increments this so that
// async callbacks from a previous session self-terminate on check.
let _scanGen = 0

export default function BarcodeScanner({ onScan, onClose }: BarcodeScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isSecure, setIsSecure] = useState(true)
  const [ready, setReady] = useState(false)
  const [detected, setDetected] = useState(false)
  const [scannedCode, setScannedCode] = useState<string | null>(null)
  const [manualCode, setManualCode] = useState('')
  const [showManual, setShowManual] = useState(false)
  const [retryKey, setRetryKey] = useState(0)
  const onScanRef = useRef(onScan)
  useEffect(() => { onScanRef.current = onScan }, [onScan])

  useEffect(() => {
    const secure =
      window.isSecureContext ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1'
    setIsSecure(secure)
    setError(null)
    setReady(false)
    setDetected(false)
    setScannedCode(null)

    if (!secure) {
      setError('Le navigateur bloque la caméra sur les connexions non-sécurisées (HTTP). Utilisez HTTPS ou testez sur localhost.')
      return
    }

    const myGen = ++_scanGen
    const mountId = myGen.toString(16).toUpperCase()
    let rafId: number | null = null
    let isDetected = false
    console.log(`[Scanner #${mountId}] mount`)

    function handleResult(code: string) {
      if (isDetected || myGen !== _scanGen) return
      isDetected = true
      console.log(`[Scanner #${mountId}] ✅ "${code}"`)
      setScannedCode(code)
      setDetected(true)
      if ('vibrate' in navigator) navigator.vibrate([100, 50, 100])
      setTimeout(() => onScanRef.current(code), 800)
    }

    // Detect when iOS backgrounds the PWA and kills the camera track silently
    function handleVisibilityChange() {
      if (document.visibilityState !== 'visible' || myGen !== _scanGen || isDetected) return
      const track = streamRef.current?.getVideoTracks()[0]
      if (track && track.readyState === 'ended') {
        setReady(false)
        setError('La caméra a été interrompue (app mise en arrière-plan). Appuyez sur "Réessayer".')
      }
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)

    // ── Pre-load WASM immediately (parallel with camera permission prompt) ─
    //
    // The camera permission dialog can take several seconds.  Instead of
    // loading ZBar WASM *after* the camera is ready, we fire both in parallel
    // so the WASM is already warm by the time the video starts playing.
    //
    // Native BarcodeDetector (Chrome/Android, iOS 17.2+) needs no preload.
    // For every other browser we kick off the WASM import right now.
    //
    // The Emscripten loader resolves "zbar.wasm" relative to import.meta.url,
    // which inside a Next.js chunk points to /_next/static/chunks/ — a path
    // that doesn't contain the binary.  We intercept fetch() so any request
    // matching /zbar\.wasm$/ is redirected to /zbar.wasm (public/).
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    type Detector = { detect: (v: HTMLVideoElement) => Promise<Array<{rawValue: string}>> }
    let detectorPromise: Promise<Detector | null>

    const hasNative = 'BarcodeDetector' in window
    if (hasNative) {
      detectorPromise = (async () => {
        try {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const supported: string[] = await (window as any).BarcodeDetector.getSupportedFormats()
          if (supported.includes('ean_13')) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const det = new (window as any).BarcodeDetector({ formats: BARCODE_FORMATS })
            console.log(`[Scanner #${mountId}] engine=native-BarcodeDetector`)
            return det as Detector
          }
        } catch {
          console.log(`[Scanner #${mountId}] native BarcodeDetector unavailable`)
        }
        return null   // fall through to WASM below
      })()
    } else {
      detectorPromise = Promise.resolve(null)
    }

    // If native isn't available (or doesn't support EAN), start WASM now
    detectorPromise = detectorPromise.then(async (native) => {
      if (native) return native

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const origFetch = (globalThis as any).fetch as typeof fetch
      let interceptorActive = true
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ;(globalThis as any).fetch = (input: RequestInfo | URL, init?: RequestInit) => {
        if (interceptorActive && String(input).match(/zbar\.wasm(\?.*)?$/)) {
          console.log(`[Scanner #${mountId}] WASM fetch intercepted → /zbar.wasm`)
          return origFetch('/zbar.wasm', init)
        }
        return origFetch(input, init)
      }

      try {
        const { scanImageData, getDefaultScanner, ZBarSymbolType, ZBarConfigType } =
          await import('@undecaf/zbar-wasm')

        const FORMAT_MAP: Record<string, number[]> = {
          ean_13:   [ZBarSymbolType.ZBAR_EAN13],
          ean_8:    [ZBarSymbolType.ZBAR_EAN8],
          code_128: [ZBarSymbolType.ZBAR_CODE128],
          code_39:  [ZBarSymbolType.ZBAR_CODE39],
          upc_a:    [ZBarSymbolType.ZBAR_UPCA, ZBarSymbolType.ZBAR_EAN13],
          upc_e:    [ZBarSymbolType.ZBAR_UPCE, ZBarSymbolType.ZBAR_EAN13],
        }

        const zbScanner = await getDefaultScanner()
        zbScanner.setConfig(ZBarSymbolType.ZBAR_NONE, ZBarConfigType.ZBAR_CFG_ENABLE, 0)
        BARCODE_FORMATS.forEach(fmt => {
          ;(FORMAT_MAP[fmt] ?? []).forEach(type =>
            zbScanner.setConfig(type, ZBarConfigType.ZBAR_CFG_ENABLE, 1)
          )
        })

        const offscreen = new OffscreenCanvas(1, 1)
        console.log(`[Scanner #${mountId}] engine=ZBar-WASM-direct`)
        return {
          detect: async (video: HTMLVideoElement) => {
            offscreen.width  = video.videoWidth
            offscreen.height = video.videoHeight
            const ctx = offscreen.getContext('2d') as OffscreenCanvasRenderingContext2D
            ctx.drawImage(video, 0, 0)
            const imgData = ctx.getImageData(0, 0, offscreen.width, offscreen.height)
            const symbols = await scanImageData(imgData, zbScanner)
            return symbols.map(s => ({ rawValue: s.decode() }))
          },
        } satisfies Detector
      } catch (e) {
        console.error(`[Scanner #${mountId}] Failed to load ZBar WASM:`, e)
        return null
      } finally {
        interceptorActive = false
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ;(globalThis as any).fetch = origFetch
      }
    })

    async function startScanner() {
      if (!videoRef.current) return

      // ── Step 1: camera stream ──────────────────────────────────────────
      let stream: MediaStream
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: VIDEO_CONSTRAINTS })
      } catch (e: unknown) {
        if (myGen !== _scanGen) return
        const err = e as Error
        console.error(`[Scanner #${mountId}] getUserMedia [${err.name}]:`, err.message)
        if (err.name === 'NotAllowedError')
          setError("Caméra bloquée : autorisez l'accès dans les paramètres du navigateur.")
        else if (err.name === 'NotFoundError')
          setError('Aucune caméra trouvée sur cet appareil.')
        else if (err.name === 'NotReadableError')
          setError("La caméra est utilisée par une autre application. Fermez-la et réessayez.")
        else
          setError(`Erreur caméra : ${err.message || 'inconnue'}`)
        return
      }

      if (myGen !== _scanGen) { stream.getTracks().forEach(t => t.stop()); return }

      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (myGen !== _scanGen || isDetected) return
        setReady(false)
        setError('La caméra a été interrompue. Appuyez sur "Réessayer".')
      })

      streamRef.current = stream
      videoRef.current.srcObject = stream

      // ── Step 2: playback ───────────────────────────────────────────────
      try {
        await videoRef.current.play()
      } catch (e: unknown) {
        if (myGen !== _scanGen) return
        const err = e as Error
        if (err.name !== 'AbortError') {
          console.error(`[Scanner #${mountId}] play() [${err.name}]:`, err.message)
          setError(`Impossible de démarrer la vidéo : ${err.message || err.name}`)
          return
        }
      }

      if (myGen !== _scanGen) return
      setReady(true)

      // ── Step 3: wait for detector (likely already loaded) ─────────────
      const detector = await detectorPromise
      if (myGen !== _scanGen) return
      if (!detector) {
        setError("Le scanner ne peut pas s'initialiser sur ce navigateur. Utilisez la saisie manuelle.")
        return
      }

      if (myGen !== _scanGen) return
      const det = detector  // rebind so TypeScript knows it's non-null inside tick()

      // ── Step 4: scan loop ──────────────────────────────────────────────
      //
      // Design decisions:
      //  • requestAnimationFrame drives the loop — no arbitrary setTimeout delays
      //  • detect() is async and awaited; next frame fires after it resolves
      //  • We only count ERRORS (not "no barcode found") for circuit-breaking.
      //    "No barcode found" just means the user hasn't aimed yet — keep trying.
      //  • If detect() throws 5 consecutive errors, the engine is broken on this
      //    device — surface a user-friendly message instead of looping forever.
      let consecutiveErrors = 0

      async function tick() {
        if (myGen !== _scanGen || isDetected || !videoRef.current) return

        // Wait until the video has actual frame data
        const v = videoRef.current
        if (v.readyState < 2 || v.videoWidth === 0 || v.videoHeight === 0) {
          rafId = requestAnimationFrame(tick)
          return
        }

        try {
          const results = await det.detect(v)
          consecutiveErrors = 0   // successful call resets error streak
          if (results.length > 0) {
            handleResult(results[0].rawValue)
            return
          }
        } catch (e) {
          if (myGen !== _scanGen) return
          consecutiveErrors++
          console.warn(`[Scanner #${mountId}] detect error (${consecutiveErrors}):`, e)
          if (consecutiveErrors >= 5) {
            setError("Le scanner rencontre une erreur persistante. Utilisez la saisie manuelle ou réessayez.")
            return
          }
        }

        rafId = requestAnimationFrame(tick)
      }

      rafId = requestAnimationFrame(tick)
    }

    startScanner()

    return () => {
      console.log(`[Scanner #${mountId}] cleanup`)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      _scanGen++
      if (rafId !== null) cancelAnimationFrame(rafId)
      streamRef.current?.getTracks().forEach(t => t.stop())
      streamRef.current = null
      if (videoRef.current) videoRef.current.srcObject = null
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retryKey])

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
        {/* Video */}
        <video
          ref={videoRef}
          className="absolute inset-0 w-full h-full object-cover"
          autoPlay
          playsInline
          muted
          onPlaying={() => setReady(true)}
        />

        {/* Scanning overlay */}
        {!error && ready && !detected && !showManual && (
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <div className="absolute inset-0 bg-black/40" />
            <div className="relative z-10 w-72 h-36">
              <span className="absolute top-0 left-0 w-7 h-7 border-t-4 border-l-4 border-green-400 rounded-tl-md" />
              <span className="absolute top-0 right-0 w-7 h-7 border-t-4 border-r-4 border-green-400 rounded-tr-md" />
              <span className="absolute bottom-0 left-0 w-7 h-7 border-b-4 border-l-4 border-green-400 rounded-bl-md" />
              <span className="absolute bottom-0 right-0 w-7 h-7 border-b-4 border-r-4 border-green-400 rounded-br-md" />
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

        {/* Initializing */}
        {!error && !ready && !showManual && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/70 z-10">
            <div className="w-10 h-10 border-4 border-white/20 border-t-white rounded-full animate-spin mb-4" />
            <p className="text-white text-sm font-medium">Initialisation de la caméra…</p>
          </div>
        )}

        {/* Manual entry button */}
        {!error && !detected && !showManual && ready && (
          <button
            onClick={() => setShowManual(true)}
            className="absolute bottom-8 left-1/2 -translate-x-1/2 bg-white/20 border border-white/40 text-white px-5 py-2.5 rounded-xl text-sm font-medium backdrop-blur-sm pointer-events-auto z-20"
          >
            Saisir le numéro AMM manuellement
          </button>
        )}

        {/* Detection success */}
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

        {/* Error */}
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
            <button
              onClick={() => setRetryKey(k => k + 1)}
              className="w-full bg-blue-600 text-white px-6 py-3 rounded-xl text-sm font-bold mb-3 shadow-lg"
            >
              Réessayer la caméra
            </button>
            <button
              onClick={() => setShowManual(true)}
              className="w-full bg-green-600 text-white px-6 py-3 rounded-xl text-sm font-bold mb-3 shadow-lg"
            >
              Saisir le numéro AMM
            </button>
            <button onClick={onClose} className="text-gray-400 text-sm">Fermer</button>
          </div>
        )}

        {/* Manual entry */}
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
            <button onClick={handleManualSubmit} className="w-full bg-green-600 text-white py-4 rounded-xl font-bold shadow-lg">
              Valider
            </button>
            <button onClick={() => setShowManual(false)} className="mt-6 text-gray-400 underline uppercase text-xs tracking-widest">
              Retour caméra
            </button>
          </div>
        )}
      </div>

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
