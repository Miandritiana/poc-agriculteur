'use client'

import { useEffect, useRef, useState } from 'react'
import type { BrowserMultiFormatReader } from '@zxing/library'

interface ScannerProps {
  onScan: (code: string) => void
  onClose: () => void
}

export function Scanner({ onScan, onClose }: ScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [scanning, setScanning] = useState(true)
  const streamRef = useRef<MediaStream | null>(null)
  const readerRef = useRef<BrowserMultiFormatReader | null>(null)

  useEffect(() => {
    let active = true

    async function startScanner() {
      try {
        // Dynamic import to avoid SSR issues
        const { BrowserMultiFormatReader } = await import('@zxing/library')

        const reader = new BrowserMultiFormatReader()
        readerRef.current = reader

        // Request camera — prefer rear camera on mobile
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
        })

        if (!active) {
          stream.getTracks().forEach(t => t.stop())
          return
        }

        streamRef.current = stream

        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play()
        }

        // Continuous decode loop
        const decode = async () => {
          if (!active || !videoRef.current) return
          try {
            const result = await reader.decodeFromVideoElement(videoRef.current)
            if (result && active) {
              setScanning(false)
              onScan(result.getText())
            }
          } catch (e: unknown) {
            const err = e as { name?: string; message?: string }
            if (err?.name !== 'NotFoundException' && active) {
              // NotFoundException just means no barcode in frame yet — keep looping
              if (err?.message && !err.message.includes('No MultiFormat Readers')) {
                console.warn('Scanner decode error', err)
              }
            }
            if (active) setTimeout(decode, 300)
          }
        }

        decode()
      } catch (e: unknown) {
        const err = e as { name?: string; message?: string }
        if (active) {
          if (err?.name === 'NotAllowedError') {
            setError('Accès caméra refusé — autorisez la caméra dans votre navigateur.')
          } else if (err?.name === 'NotFoundError') {
            setError('Aucune caméra détectée sur cet appareil.')
          } else {
            setError(`Erreur caméra: ${err?.message || String(err)}`)
          }
        }
      }
    }

    startScanner()

    return () => {
      active = false
      streamRef.current?.getTracks().forEach(t => t.stop())
      readerRef.current?.reset?.()
    }
  }, [onScan])

  return (
    <div className="fixed inset-0 bg-black z-50 flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-black/80">
        <span className="text-white font-medium text-sm">Scanner le code-barres AMM</span>
        <button
          onClick={onClose}
          className="text-white text-2xl leading-none px-2"
          aria-label="Fermer"
        >
          ✕
        </button>
      </div>

      {/* Camera view */}
      <div className="relative flex-1 flex items-center justify-center overflow-hidden">
        <video
          ref={videoRef}
          className="w-full h-full object-cover"
          playsInline
          muted
        />

        {/* Scan overlay */}
        {scanning && !error && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="relative w-64 h-40">
              {/* Corner brackets */}
              <span className="absolute top-0 left-0 w-8 h-8 border-t-4 border-l-4 border-green-400 rounded-tl" />
              <span className="absolute top-0 right-0 w-8 h-8 border-t-4 border-r-4 border-green-400 rounded-tr" />
              <span className="absolute bottom-0 left-0 w-8 h-8 border-b-4 border-l-4 border-green-400 rounded-bl" />
              <span className="absolute bottom-0 right-0 w-8 h-8 border-b-4 border-r-4 border-green-400 rounded-br" />
              {/* Animated scan line */}
              <span className="absolute left-2 right-2 h-0.5 bg-green-400 opacity-80 animate-bounce top-1/2" />
            </div>
            <p className="absolute bottom-24 text-white text-sm text-center px-6">
              Pointez la caméra vers le code-barres du produit
            </p>
          </div>
        )}

        {/* Success flash */}
        {!scanning && !error && (
          <div className="absolute inset-0 bg-green-500/20 flex items-center justify-center">
            <div className="bg-green-600 text-white px-6 py-3 rounded-xl text-lg font-semibold">
              ✅ Code détecté !
            </div>
          </div>
        )}

        {/* Error state */}
        {error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center px-8 bg-black/70">
            <p className="text-red-400 text-center mb-6">{error}</p>
            <button
              onClick={onClose}
              className="bg-white text-gray-800 px-6 py-2 rounded-lg text-sm font-medium"
            >
              Fermer
            </button>
          </div>
        )}
      </div>

      {/* Manual entry fallback */}
      <div className="bg-black/80 px-4 py-3 text-center">
        <p className="text-gray-400 text-xs">
          Code-barres introuvable ?{' '}
          <button
            className="text-green-400 underline"
            onClick={() => {
              const code = prompt('Entrer le numéro AMM manuellement :')
              if (code?.trim()) onScan(code.trim())
            }}
          >
            Saisir manuellement
          </button>
        </p>
      </div>
    </div>
  )
}