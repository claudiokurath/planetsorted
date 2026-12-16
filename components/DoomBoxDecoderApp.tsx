'use client'

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { StandaloneToolShell } from '@/components/StandaloneToolShell'
import {
  FREE_LIMIT,
  ROOM_SUGGESTIONS,
  STORAGE_KEY,
  autoSummaryForContents,
  buildContentsPreview,
  buildManifestCsv,
  buildQrCells,
  capitalise,
  createDemoBoxes,
  formatBoxNumber,
  parseTypedContents,
  sanitizePersistedState,
  searchBoxes,
  seedContentsFromFilename,
  splitVoiceTranscript,
  type CaptureMode,
  type DoomBox,
  type DoomBoxPersistedState,
  type DoomBoxScreen,
} from '@/lib/doomBoxDecoder'

interface SpeechRecognitionResultLike {
  isFinal: boolean
  0: { transcript: string }
}

interface SpeechRecognitionEventLike {
  resultIndex: number
  results: ArrayLike<SpeechRecognitionResultLike>
}

interface SpeechRecognitionErrorEventLike {
  error: string
}

interface SpeechRecognitionLike {
  continuous: boolean
  interimResults: boolean
  lang: string
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor
    webkitSpeechRecognition?: SpeechRecognitionConstructor
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

const EMPTY_STATE: DoomBoxPersistedState = { boxes: [], nextNumber: 1, isPaid: false }
let cachedState: DoomBoxPersistedState | null = null
const storeListeners = new Set<() => void>()

function readPersistedSnapshot(): DoomBoxPersistedState {
  if (typeof window === 'undefined') return EMPTY_STATE
  if (cachedState) return cachedState
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    cachedState = raw ? sanitizePersistedState(JSON.parse(raw)) : EMPTY_STATE
  } catch {
    cachedState = EMPTY_STATE
  }
  return cachedState
}

function getServerPersistedSnapshot(): DoomBoxPersistedState {
  return EMPTY_STATE
}

function subscribePersisted(listener: () => void): () => void {
  storeListeners.add(listener)
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) {
      cachedState = null
      listener()
    }
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage)
  }
  return () => {
    storeListeners.delete(listener)
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage)
    }
  }
}

function updatePersistedState(
  updater: (prev: DoomBoxPersistedState) => DoomBoxPersistedState
): void {
  const next = updater(readPersistedSnapshot())
  cachedState = next
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Storage may be unavailable or full (e.g. large photo data URL)
  }
  for (const listener of storeListeners) listener()
}

function subscribeNoop(): () => void {
  return () => {}
}

function formatPackedDate(iso: string, mode: 'short' | 'month' | 'long' = 'short'): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  if (mode === 'month') {
    return date.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })
  }
  if (mode === 'long') {
    return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' })
  }
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

function PrintableLabel({ box, sheet = false }: { box: DoomBox; sheet?: boolean }) {
  const num = formatBoxNumber(box.number)
  const date = formatPackedDate(box.createdAt, 'short')
  const preview = buildContentsPreview(box.contents, 6)
  const qr = useMemo(() => buildQrCells(box.number), [box.number])
  const svgDim = qr.size * qr.cellSize

  return (
    <div
      className={
        sheet
          ? 'dbd-a4-label bg-white text-[#111111] border-2 border-dashed border-[#cccccc] p-5 flex flex-col justify-between break-inside-avoid'
          : 'bg-white text-[#111111] border-2 border-[#111111] p-6 max-w-md mx-auto shadow-2xl'
      }
    >
      <div className="flex items-start justify-between gap-4 border-b-2 border-[#111111] pb-3.5 mb-3.5">
        <div>
          <div className="text-[44px] font-black leading-none tracking-tight text-[#111111] font-mono">
            {num}
          </div>
          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#555555] mt-1">
            Doom Box
          </div>
        </div>
        <div
          className="w-12 h-12 shrink-0 border border-[#dddddd] p-0.5 bg-white"
          title="Visual box marker"
          aria-hidden="true"
        >
          <svg
            viewBox={`0 0 ${svgDim} ${svgDim}`}
            className="w-full h-full block"
            xmlns="http://www.w3.org/2000/svg"
          >
            {qr.rects.map((rect, idx) => (
              <rect
                key={idx}
                x={rect.x}
                y={rect.y}
                width={qr.cellSize}
                height={qr.cellSize}
                fill="#111111"
              />
            ))}
          </svg>
        </div>
      </div>

      <div className="text-lg font-extrabold text-[#111111] leading-snug mb-1">
        {box.summary || 'Untitled box'}
      </div>
      <div className="text-xs font-bold uppercase tracking-wider text-[#555555] mb-3">
        {box.room || 'Unspecified'}
      </div>
      <div className="text-xs text-[#333333] leading-relaxed border-t border-[#e5e5e5] pt-2.5 mb-3">
        {preview}
      </div>
      <div className="flex items-center justify-between text-[11px] text-[#666666] border-t border-[#e5e5e5] pt-2">
        <span>Packed {date}</span>
        <span className="font-extrabold tracking-[0.16em] text-[#111111]">SOR7ED</span>
      </div>
    </div>
  )
}

export function DoomBoxDecoderApp() {
  const persisted = useSyncExternalStore(
    subscribePersisted,
    readPersistedSnapshot,
    getServerPersistedSnapshot
  )
  const [screen, setScreen] = useState<DoomBoxScreen>('landing')

  // Capture draft state
  const [mode, setMode] = useState<CaptureMode>('photo')
  const [contents, setContents] = useState<string[]>([])
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null)
  const [room, setRoom] = useState('')
  const [summary, setSummary] = useState('')
  const [summaryManual, setSummaryManual] = useState(false)
  const summaryManualRef = useRef(false)
  const [typedRaw, setTypedRaw] = useState('')
  const [chipInput, setChipInput] = useState('')
  const [isDragOver, setIsDragOver] = useState(false)

  // Voice state
  const voiceSupported = useSyncExternalStore(
    subscribeNoop,
    () => getSpeechRecognitionCtor() !== null,
    () => false
  )
  const [isRecording, setIsRecording] = useState(false)
  const [voiceInterim, setVoiceInterim] = useState('')
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const isRecordingRef = useRef(false)
  const voiceBufferRef = useRef('')

  // Search / selection / modals / print
  const [query, setQuery] = useState('')
  const [selectedBoxId, setSelectedBoxId] = useState<string | null>(null)
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null)
  const [upgradeOpen, setUpgradeOpen] = useState(false)
  const [printingSingleBox, setPrintingSingleBox] = useState<DoomBox | null>(null)

  // Toast
  const [toast, setToast] = useState<string | null>(null)
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Refs
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const searchInputRef = useRef<HTMLInputElement | null>(null)
  const chipInputRef = useRef<HTMLInputElement | null>(null)

  const { boxes, nextNumber, isPaid } = persisted

  const showToast = useCallback((message: string) => {
    setToast(message)
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    toastTimerRef.current = setTimeout(() => setToast(null), 2400)
  }, [])

  // Escape closes modals
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setUpgradeOpen(false)
        setPendingDeleteId(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  // Cleanup toast timer & speech recognition on unmount
  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
      isRecordingRef.current = false
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop()
        } catch {
          // ignore
        }
      }
    }
  }, [])

  // Autofocus search input when entering search screen
  useEffect(() => {
    if (screen === 'search') {
      const id = setTimeout(() => searchInputRef.current?.focus(), 50)
      return () => clearTimeout(id)
    }
  }, [screen])

  const stopRecording = useCallback(() => {
    isRecordingRef.current = false
    setIsRecording(false)
    setVoiceInterim('')
    voiceBufferRef.current = ''
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop()
      } catch {
        // ignore
      }
    }
  }, [])

  const navigate = useCallback(
    (next: DoomBoxScreen) => {
      if (next === 'print-sheet' && !isPaid) {
        setUpgradeOpen(true)
        return
      }
      if (next !== 'capture') stopRecording()
      setScreen(next)
      if (typeof window !== 'undefined') window.scrollTo({ top: 0 })
    },
    [isPaid, stopRecording]
  )

  const syncAutoSummary = useCallback(
    (nextContents: string[], manual: boolean) => {
      if (!manual) {
        setSummary(autoSummaryForContents(nextContents))
      }
    },
    []
  )

  const startNewBox = useCallback(() => {
    if (!isPaid && boxes.length >= FREE_LIMIT) {
      setUpgradeOpen(true)
      return
    }
    stopRecording()
    setMode('photo')
    setContents([])
    setPhotoDataUrl(null)
    setRoom('')
    setSummary('')
    setSummaryManual(false)
    summaryManualRef.current = false
    setTypedRaw('')
    setChipInput('')
    setVoiceInterim('')
    if (fileInputRef.current) fileInputRef.current.value = ''
    setScreen('capture')
    if (typeof window !== 'undefined') window.scrollTo({ top: 0 })
  }, [boxes.length, isPaid, stopRecording])

  const handlePhotoFile = useCallback(
    (file: File | undefined) => {
      if (!file || !file.type.startsWith('image/')) return
      const reader = new FileReader()
      reader.onload = (ev) => {
        const result = typeof ev.target?.result === 'string' ? ev.target.result : null
        setPhotoDataUrl(result)
        const seeded = seedContentsFromFilename(file.name)
        setContents((prev) => {
          const seen = new Set(prev.map((c) => c.toLowerCase()))
          const next = [...prev]
          for (const item of seeded) {
            if (!seen.has(item.toLowerCase())) {
              seen.add(item.toLowerCase())
              next.push(item)
            }
          }
          syncAutoSummary(next, summaryManual)
          return next
        })
        showToast('Photo added. Edit the item list below.')
      }
      reader.readAsDataURL(file)
    },
    [showToast, summaryManual, syncAutoSummary]
  )

  const clearPhoto = useCallback(() => {
    setPhotoDataUrl(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }, [])

  const toggleRecording = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor()
    if (!Ctor) return

    if (isRecordingRef.current) {
      stopRecording()
      return
    }

    if (!recognitionRef.current) {
      const rec = new Ctor()
      rec.continuous = true
      rec.interimResults = true
      rec.lang = 'en-GB'
      rec.onresult = (event) => {
        let interim = ''
        let finalText = ''
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i]
          if (res.isFinal) finalText += res[0].transcript + ' '
          else interim += res[0].transcript
        }
        if (finalText) {
          voiceBufferRef.current += finalText
          const hasSeparator = /[,.]|\band\b/i.test(voiceBufferRef.current)
          if (hasSeparator) {
            const committed = voiceBufferRef.current
            voiceBufferRef.current = ''
            setContents((prev) => {
              const added = splitVoiceTranscript(committed, prev)
              if (added.length === 0) return prev
              const next = [...prev, ...added]
              syncAutoSummary(next, summaryManualRef.current)
              return next
            })
          } else {
            voiceBufferRef.current = voiceBufferRef.current.trim()
          }
        }
        setVoiceInterim(interim)
      }
      rec.onerror = (event) => {
        if (event.error === 'not-allowed') {
          showToast('Microphone blocked. Enable it in browser settings.')
        } else if (event.error !== 'no-speech') {
          showToast(`Voice error: ${event.error}`)
        }
        stopRecording()
      }
      rec.onend = () => {
        if (isRecordingRef.current) {
          try {
            rec.start()
          } catch {
            // ignore restart race
          }
        }
      }
      recognitionRef.current = rec
    }

    try {
      recognitionRef.current.start()
      isRecordingRef.current = true
      setIsRecording(true)
    } catch {
      showToast('Could not start recording')
    }
  }, [showToast, stopRecording, syncAutoSummary])

  const handleTypedChange = useCallback(
    (value: string) => {
      setTypedRaw(value)
      const parsed = parseTypedContents(value)
      setContents(parsed)
      syncAutoSummary(parsed, summaryManual)
    },
    [summaryManual, syncAutoSummary]
  )

  const addChipFromInput = useCallback(() => {
    const trimmed = chipInput.trim()
    if (!trimmed) return
    const nextItem = capitalise(trimmed)
    setContents((prev) => {
      const next = [...prev, nextItem]
      if (mode === 'type') setTypedRaw(next.join('\n'))
      syncAutoSummary(next, summaryManual)
      return next
    })
    setChipInput('')
    chipInputRef.current?.focus()
  }, [chipInput, mode, summaryManual, syncAutoSummary])

  const removeContent = useCallback(
    (index: number) => {
      setContents((prev) => {
        const next = prev.filter((_, i) => i !== index)
        if (mode === 'type') setTypedRaw(next.join('\n'))
        syncAutoSummary(next, summaryManual)
        return next
      })
    },
    [mode, summaryManual, syncAutoSummary]
  )

  const sealBox = useCallback(() => {
    if (contents.length === 0) return
    if (!isPaid && boxes.length >= FREE_LIMIT) {
      setUpgradeOpen(true)
      return
    }
    stopRecording()
    const newBox: DoomBox = {
      id: `box_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      number: nextNumber,
      room: room.trim() || 'Unspecified',
      summary: summary.trim() || autoSummaryForContents(contents),
      contents: [...contents],
      photoDataUrl: isPaid ? photoDataUrl : null,
      createdAt: new Date().toISOString(),
    }
    updatePersistedState((prev) => ({
      ...prev,
      boxes: [...prev.boxes, newBox],
      nextNumber: prev.nextNumber + 1,
    }))
    setSelectedBoxId(newBox.id)
    setScreen('box-saved')
    showToast(`Box ${formatBoxNumber(newBox.number)} sealed.`)
    if (typeof window !== 'undefined') window.scrollTo({ top: 0 })
  }, [boxes.length, contents, isPaid, nextNumber, photoDataUrl, room, showToast, stopRecording, summary])

  const triggerSingleLabelPrint = useCallback((box: DoomBox) => {
    setPrintingSingleBox(box)
    setTimeout(() => {
      window.print()
      setTimeout(() => setPrintingSingleBox(null), 500)
    }, 60)
  }, [])

  const openBox = useCallback((id: string) => {
    setSelectedBoxId(id)
    setScreen('box-detail')
    if (typeof window !== 'undefined') window.scrollTo({ top: 0 })
  }, [])

  const confirmDelete = useCallback(() => {
    if (!pendingDeleteId) return
    updatePersistedState((prev) => ({
      ...prev,
      boxes: prev.boxes.filter((b) => b.id !== pendingDeleteId),
    }))
    setPendingDeleteId(null)
    setSelectedBoxId(null)
    showToast('Box deleted')
    setScreen('boxes')
  }, [pendingDeleteId, showToast])

  const exportManifest = useCallback(() => {
    if (!isPaid) {
      setUpgradeOpen(true)
      return
    }
    if (boxes.length === 0) {
      showToast('No boxes to export')
      return
    }
    const csv = buildManifestCsv(boxes)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'doom-box-manifest.csv'
    document.body.appendChild(link)
    link.click()
    setTimeout(() => {
      URL.revokeObjectURL(url)
      link.remove()
    }, 100)
    showToast('Manifest downloaded')
  }, [boxes, isPaid, showToast])

  const activatePremium = useCallback(() => {
    updatePersistedState((prev) => ({ ...prev, isPaid: true }))
    setUpgradeOpen(false)
    showToast('Premium unlocked in this browser — unlimited boxes')
  }, [showToast])

  const loadDemo = useCallback(() => {
    const demo = createDemoBoxes()
    updatePersistedState((prev) => ({
      ...prev,
      boxes: demo,
      nextNumber: demo.length + 1,
    }))
    setQuery('')
    setScreen('search')
    showToast('Loaded 5 demo boxes — try searching "charger"')
    if (typeof window !== 'undefined') window.scrollTo({ top: 0 })
  }, [showToast])

  const selectedBox = useMemo(
    () => boxes.find((b) => b.id === selectedBoxId) ?? null,
    [boxes, selectedBoxId]
  )

  const searchResults = useMemo(() => searchBoxes(query, boxes), [boxes, query])

  const sortedBoxesNewest = useMemo(
    () => [...boxes].sort((a, b) => b.number - a.number),
    [boxes]
  )

  const sortedBoxesAscending = useMemo(
    () => [...boxes].sort((a, b) => a.number - b.number),
    [boxes]
  )

  const totalItems = useMemo(
    () => boxes.reduce((sum, b) => sum + b.contents.length, 0),
    [boxes]
  )

  const hasBoxes = boxes.length > 0

  return (
    <StandaloneToolShell title="Doom Box Decoder" category="Growth">
      <style>{`
        @keyframes dbd-pulse {
          0%, 100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.45); }
          50% { box-shadow: 0 0 0 14px rgba(239, 68, 68, 0); }
        }
        .dbd-mic-recording { animation: dbd-pulse 1.5s infinite; }
        @media print {
          body { background: #ffffff !important; color: #111111 !important; }
          .sorted-tool-masthead,
          .dbd-no-print { display: none !important; }
          .dbd-a4-sheet {
            box-shadow: none !important;
            border: none !important;
            padding: 0 !important;
            max-width: none !important;
          }
          .dbd-a4-label { page-break-inside: avoid; break-inside: avoid; }
        }
      `}</style>

      {/* Isolated single-label print container */}
      {printingSingleBox ? (
        <div className="hidden print:block p-8 bg-white">
          <PrintableLabel box={printingSingleBox} />
        </div>
      ) : null}

      <div
        className={`min-h-screen bg-black text-[#F2F2F2] ${
          printingSingleBox ? 'print:hidden' : ''
        }`}
      >
        {/* Tool sub-navigation */}
        <nav
          aria-label="Doom Box Decoder navigation"
          className="dbd-no-print sticky top-0 z-30 border-b border-white/12 bg-black/90 backdrop-blur"
        >
          <div className="mx-auto max-w-5xl px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => navigate('landing')}
              className="flex items-center gap-2.5 text-left group"
            >
              <span className="inline-flex h-7 w-7 items-center justify-center border border-[#FFBA2E]/50 bg-[#FFBA2E]/10 text-[#FFBA2E] text-xs font-mono font-bold">
                DB
              </span>
              <span className="font-bebas text-lg tracking-wide uppercase text-white group-hover:text-[#FFBA2E] transition-colors">
                Doom Box Decoder
              </span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {!isPaid ? (
                <span
                  className={`rounded-full border px-3 py-1 text-xs font-mono ${
                    boxes.length >= FREE_LIMIT
                      ? 'border-red-500/40 bg-red-500/10 text-red-400'
                      : 'border-white/15 bg-white/5 text-neutral-300'
                  }`}
                >
                  {boxes.length} / {FREE_LIMIT} free
                </span>
              ) : (
                <span className="rounded-full border border-[#FFBA2E]/50 bg-[#FFBA2E]/10 px-3 py-1 text-xs font-mono text-[#FFBA2E]">
                  Premium
                </span>
              )}

              {hasBoxes ? (
                <>
                  <button
                    type="button"
                    onClick={() => navigate('search')}
                    className={`px-3 py-1.5 text-xs font-medium border transition-colors ${
                      screen === 'search'
                        ? 'border-[#FFBA2E] text-[#FFBA2E] bg-[#FFBA2E]/10'
                        : 'border-white/15 text-neutral-300 hover:border-white/40 hover:text-white'
                    }`}
                  >
                    Search
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('boxes')}
                    className={`px-3 py-1.5 text-xs font-medium border transition-colors ${
                      screen === 'boxes' || screen === 'box-detail'
                        ? 'border-[#FFBA2E] text-[#FFBA2E] bg-[#FFBA2E]/10'
                        : 'border-white/15 text-neutral-300 hover:border-white/40 hover:text-white'
                    }`}
                  >
                    All boxes ({boxes.length})
                  </button>
                </>
              ) : null}

              {!isPaid ? (
                <button
                  type="button"
                  onClick={() => setUpgradeOpen(true)}
                  className="px-3 py-1.5 text-xs font-medium border border-[#FFBA2E]/40 text-[#FFBA2E] hover:bg-[#FFBA2E]/10 transition-colors"
                >
                  Upgrade
                </button>
              ) : null}

              {hasBoxes && screen !== 'capture' ? (
                <button
                  type="button"
                  onClick={startNewBox}
                  className="px-3.5 py-1.5 text-xs font-semibold bg-[#FFBA2E] text-black hover:bg-[#ffd06b] transition-colors"
                >
                  + New box
                </button>
              ) : null}
            </div>
          </div>
        </nav>

        {/* ═══════════════════════ LANDING ═══════════════════════ */}
        {screen === 'landing' ? (
          <div className="mx-auto max-w-5xl px-4 sm:px-6 py-12 sm:py-16 space-y-16">
            <section className="text-center max-w-3xl mx-auto">
              <span className="sor7ed-pill">Never lose a spare charger again</span>
              <h1 className="mt-6 font-bebas text-5xl sm:text-6xl uppercase tracking-wide text-white leading-[1.05]">
                Photograph a box.{' '}
                <span className="text-[#FFBA2E]">Find what&apos;s in it, months later.</span>
              </h1>
              <p className="mt-5 text-base sm:text-lg text-neutral-300 max-w-xl mx-auto">
                You&apos;re not disorganised. The box just needs a memory. Snap a photo, dictate a
                list, or type what went in — get a printable label and an instant searchable
                inventory stored right in your browser.
              </p>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={startNewBox}
                  className="min-h-12 px-7 bg-[#FFBA2E] text-black font-semibold text-sm uppercase tracking-wider hover:bg-[#ffd06b] transition-colors"
                >
                  Log a box →
                </button>
                <button
                  type="button"
                  onClick={loadDemo}
                  className="min-h-12 px-7 border border-white/25 text-white font-medium text-sm uppercase tracking-wider hover:border-[#FFBA2E] hover:text-[#FFBA2E] transition-colors"
                >
                  See a demo
                </button>
              </div>
              <p className="mt-4 text-xs text-neutral-500">
                Nobody is grading this. Saved locally in your browser — no account required.
              </p>
            </section>

            {/* How it works — 3 numbered steps */}
            <section aria-labelledby="how-it-works-heading" className="border-t border-white/12 pt-12">
              <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#FFBA2E] text-center">
                How it works
              </p>
              <h2
                id="how-it-works-heading"
                className="mt-2 font-bebas text-3xl sm:text-4xl uppercase text-white text-center"
              >
                Three steps before you tape it shut
              </h2>
              <div className="mt-8 grid gap-4 sm:grid-cols-3">
                {[
                  {
                    step: '01',
                    title: 'Capture what went in',
                    body: 'Snap the open box, dictate hands-free while you pack, or type a quick list.',
                  },
                  {
                    step: '02',
                    title: 'Seal & print a label',
                    body: 'Get a crisp numbered label with a human summary to tape to the outside.',
                  },
                  {
                    step: '03',
                    title: 'Search six months later',
                    body: 'Type "spare charger" and jump straight to "Box 01 · Spare room" without opening five boxes.',
                  },
                ].map((item) => (
                  <div
                    key={item.step}
                    className="border border-white/12 bg-white/[0.02] p-6"
                  >
                    <div className="font-mono text-2xl font-bold text-[#FFBA2E]">{item.step}</div>
                    <h3 className="mt-3 text-base font-semibold text-white">{item.title}</h3>
                    <p className="mt-2 text-sm text-neutral-400">{item.body}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* 6-card feature grid */}
            <section aria-labelledby="features-heading" className="border-t border-white/12 pt-12">
              <h2
                id="features-heading"
                className="font-bebas text-3xl sm:text-4xl uppercase text-white text-center"
              >
                Built for panic-tidying brains
              </h2>
              <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  {
                    tag: 'Photo',
                    title: 'Snap it',
                    body: 'Take a photo of the open box before closing the lid and tweak the suggested item chips.',
                  },
                  {
                    tag: 'Voice',
                    title: 'Say it',
                    body: 'Dictate hands-free while your hands are full of cables and tape. Splits items automatically.',
                  },
                  {
                    tag: 'Type',
                    title: 'Type it',
                    body: 'Prefer a plain list? Separate items with commas or new lines and edit them as chips.',
                  },
                  {
                    tag: 'Labels',
                    title: 'Printable labels',
                    body: 'Clean high-contrast labels with a bold box number, room, and summary ready to print.',
                  },
                  {
                    tag: 'Search',
                    title: 'Instant fuzzy search',
                    body: 'Finds items even with typos, partial words, room names, or box numbers.',
                  },
                  {
                    tag: 'Memory',
                    title: 'Never buy twice',
                    body: 'Stop replacing chargers, adapters, and winter gear you already own in a mystery box.',
                  },
                ].map((card) => (
                  <div
                    key={card.title}
                    className="border border-white/12 bg-white/[0.02] p-6 hover:border-white/30 transition-colors"
                  >
                    <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#FFBA2E]">
                      {card.tag}
                    </span>
                    <h3 className="mt-2 text-base font-semibold text-white">{card.title}</h3>
                    <p className="mt-2 text-sm text-neutral-400">{card.body}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* Free vs Premium */}
            <section aria-labelledby="pricing-heading" className="border-t border-white/12 pt-12">
              <h2
                id="pricing-heading"
                className="font-bebas text-3xl sm:text-4xl uppercase text-white text-center"
              >
                Free to start, upgrade when you need more boxes
              </h2>
              <div className="mt-8 grid gap-6 sm:grid-cols-2 max-w-2xl mx-auto">
                <div className="border border-white/15 bg-white/[0.02] p-6 flex flex-col justify-between">
                  <div>
                    <div className="text-xs font-mono uppercase tracking-widest text-neutral-400">
                      Free
                    </div>
                    <div className="mt-2 font-bebas text-4xl text-white">
                      £0 <span className="text-base font-sans text-neutral-400">/ forever</span>
                    </div>
                    <ul className="mt-5 space-y-2 text-sm text-neutral-300">
                      <li>• Up to {FREE_LIMIT} boxes logged</li>
                      <li>• Photo, voice, and type capture</li>
                      <li>• Single printable box labels</li>
                      <li>• Instant fuzzy search across boxes</li>
                      <li>• Saved in this browser between visits</li>
                    </ul>
                  </div>
                  <button
                    type="button"
                    onClick={startNewBox}
                    className="mt-6 w-full py-2.5 border border-white/25 text-white text-xs font-semibold uppercase tracking-wider hover:border-[#FFBA2E] hover:text-[#FFBA2E] transition-colors"
                  >
                    Start free
                  </button>
                </div>

                <div className="border border-[#FFBA2E]/60 bg-[#FFBA2E]/[0.05] p-6 flex flex-col justify-between">
                  <div>
                    <div className="text-xs font-mono uppercase tracking-widest text-[#FFBA2E]">
                      Premium · Local Preview
                    </div>
                    <div className="mt-2 font-bebas text-4xl text-white">
                      £4 <span className="text-base font-sans text-neutral-400">/ month</span>
                    </div>
                    <ul className="mt-5 space-y-2 text-sm text-neutral-200">
                      <li>• Unlimited boxes</li>
                      <li>• Photo attachments kept on every box</li>
                      <li>• A4 printable label sheets (all boxes)</li>
                      <li>• CSV manifest export</li>
                    </ul>
                  </div>
                  <button
                    type="button"
                    onClick={() => (isPaid ? startNewBox() : setUpgradeOpen(true))}
                    className="mt-6 w-full py-2.5 bg-[#FFBA2E] text-black text-xs font-semibold uppercase tracking-wider hover:bg-[#ffd06b] transition-colors"
                  >
                    {isPaid ? 'Premium active — log a box' : 'Unlock preview'}
                  </button>
                </div>
              </div>
              <p className="mt-4 text-center text-xs text-neutral-500 max-w-xl mx-auto">
                Data stays in your browser&apos;s local storage (not synced to an account). Premium
                unlock in this build is a local demo toggle and takes no payment.
              </p>
            </section>
          </div>
        ) : null}

        {/* ═══════════════════════ CAPTURE ═══════════════════════ */}
        {screen === 'capture' ? (
          <div className="mx-auto max-w-2xl px-4 sm:px-6 py-10 space-y-6">
            <div>
              <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#FFBA2E]">
                Box {formatBoxNumber(nextNumber)}
              </p>
              <h1 className="mt-1 font-bebas text-4xl uppercase text-white">
                What&apos;s going in this box?
              </h1>
              <p className="mt-1 text-sm text-neutral-400">
                Pick whichever capture mode feels fastest right now. You can edit the item chips
                below before sealing.
              </p>
            </div>

            {/* Segmented tabs */}
            <div
              role="tablist"
              aria-label="Capture mode"
              className="grid grid-cols-3 border border-white/15 bg-white/[0.02] p-1 gap-1"
            >
              {(
                [
                  { id: 'photo', label: 'Photo' },
                  { id: 'voice', label: 'Voice' },
                  { id: 'type', label: 'Type' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={mode === tab.id}
                  onClick={() => {
                    if (tab.id !== 'voice') stopRecording()
                    setMode(tab.id)
                  }}
                  className={`py-2.5 text-xs font-semibold uppercase tracking-wider transition-colors ${
                    mode === tab.id
                      ? 'bg-[#FFBA2E] text-black'
                      : 'text-neutral-300 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* PHOTO MODE */}
            {mode === 'photo' ? (
              <div className="border border-white/15 bg-white/[0.02] p-5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="sr-only"
                  onChange={(e) => handlePhotoFile(e.target.files?.[0])}
                />

                {!photoDataUrl ? (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => fileInputRef.current?.click()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        fileInputRef.current?.click()
                      }
                    }}
                    onDragEnter={(e) => {
                      e.preventDefault()
                      setIsDragOver(true)
                    }}
                    onDragOver={(e) => {
                      e.preventDefault()
                      setIsDragOver(true)
                    }}
                    onDragLeave={(e) => {
                      e.preventDefault()
                      setIsDragOver(false)
                    }}
                    onDrop={(e) => {
                      e.preventDefault()
                      setIsDragOver(false)
                      handlePhotoFile(e.dataTransfer.files?.[0])
                    }}
                    className={`border-2 border-dashed p-8 text-center cursor-pointer transition-colors ${
                      isDragOver
                        ? 'border-[#FFBA2E] bg-[#FFBA2E]/10'
                        : 'border-white/20 hover:border-[#FFBA2E]/60'
                    }`}
                  >
                    <p className="text-sm font-semibold text-white">
                      Tap to take a photo or drop an image here
                    </p>
                    <p className="mt-1.5 text-xs text-neutral-400">
                      Suggestions use the filename as a quick hint — edit the item chips below.
                    </p>
                    {!isPaid ? (
                      <p className="mt-2 text-[11px] text-neutral-500">
                        Free tier uses the photo during capture; Premium keeps the photo attached
                        after sealing.
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photoDataUrl}
                      alt="Captured box contents"
                      className="w-full max-h-64 object-cover border border-white/15"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={clearPhoto}
                        className="px-3 py-1.5 text-xs border border-white/20 text-neutral-300 hover:border-white/50 hover:text-white"
                      >
                        Remove photo
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : null}

            {/* VOICE MODE */}
            {mode === 'voice' ? (
              <div className="border border-white/15 bg-white/[0.02] p-6 text-center space-y-4">
                {!voiceSupported ? (
                  <div className="border border-amber-500/40 bg-amber-500/10 p-4 text-left text-xs text-amber-200">
                    Voice dictation isn&apos;t supported in this browser. Switch to{' '}
                    <button
                      type="button"
                      onClick={() => setMode('photo')}
                      className="underline font-semibold text-[#FFBA2E]"
                    >
                      Photo
                    </button>{' '}
                    or{' '}
                    <button
                      type="button"
                      onClick={() => setMode('type')}
                      className="underline font-semibold text-[#FFBA2E]"
                    >
                      Type
                    </button>{' '}
                    instead.
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      aria-pressed={isRecording}
                      onClick={toggleRecording}
                      className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full border-2 text-xs font-mono uppercase font-bold transition-colors ${
                        isRecording
                          ? 'dbd-mic-recording border-red-500 bg-red-500 text-white'
                          : 'border-[#FFBA2E] bg-[#FFBA2E]/10 text-[#FFBA2E] hover:bg-[#FFBA2E] hover:text-black'
                      }`}
                    >
                      {isRecording ? 'Stop' : 'Mic'}
                    </button>
                    <p className="text-xs text-neutral-400">
                      {isRecording
                        ? 'Listening — say each item, pause or say "and" between them. Tap Stop when done.'
                        : "Tap Mic and list what's going in — pause or say \"and\" between items."}
                    </p>
                    <div className="border border-white/10 bg-black p-3 text-left text-xs text-neutral-300 min-h-12">
                      {contents.length > 0
                        ? `Captured: ${contents.join(' · ')}${voiceInterim ? ` … ${voiceInterim}` : ''}`
                        : voiceInterim || 'Your dictated contents will appear here…'}
                    </div>
                  </>
                )}
              </div>
            ) : null}

            {/* TYPE MODE */}
            {mode === 'type' ? (
              <div className="border border-white/15 bg-white/[0.02] p-5 space-y-2">
                <label
                  htmlFor="dbd-type-textarea"
                  className="block text-xs font-mono uppercase tracking-wider text-neutral-400"
                >
                  List items (one per line or separated by commas)
                </label>
                <textarea
                  id="dbd-type-textarea"
                  rows={5}
                  value={typedRaw}
                  onChange={(e) => handleTypedChange(e.target.value)}
                  placeholder={'Spare phone charger\nUSB-C cable\nTravel adapter (EU)'}
                  className="w-full bg-black border border-white/15 p-3 text-sm text-white placeholder:text-neutral-600 focus:border-[#FFBA2E] focus:outline-none"
                />
              </div>
            ) : null}

            {/* SHARED CONTENTS REVIEW CHIPS */}
            <div className="border border-white/15 bg-white/[0.02] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-mono uppercase tracking-wider text-neutral-300">
                  Box contents
                </h2>
                <span className="text-xs font-mono text-[#FFBA2E]">
                  {contents.length === 1 ? '1 item' : `${contents.length} items`}
                </span>
              </div>

              {contents.length === 0 ? (
                <p className="text-xs text-neutral-500 py-2">
                  Add something above, or type an item below ↓
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {contents.map((item, idx) => (
                    <span
                      key={`${item}-${idx}`}
                      className="inline-flex items-center gap-2 border border-white/20 bg-black px-3 py-1.5 text-xs text-white"
                    >
                      <span>{item}</span>
                      <button
                        type="button"
                        onClick={() => removeContent(idx)}
                        aria-label={`Remove ${item}`}
                        className="text-neutral-400 hover:text-red-400 transition-colors"
                      >
                        ✕
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div className="flex gap-2">
                <input
                  ref={chipInputRef}
                  type="text"
                  value={chipInput}
                  onChange={(e) => setChipInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addChipFromInput()
                    }
                  }}
                  placeholder="+ Add another item"
                  className="flex-1 bg-black border border-white/15 px-3 py-2 text-sm text-white placeholder:text-neutral-600 focus:border-[#FFBA2E] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addChipFromInput}
                  className="px-4 py-2 border border-white/25 text-xs font-semibold uppercase tracking-wider text-white hover:border-[#FFBA2E] hover:text-[#FFBA2E] transition-colors"
                >
                  Add
                </button>
              </div>
            </div>

            {/* BOX META */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="dbd-meta-room"
                  className="block text-xs font-mono uppercase tracking-wider text-neutral-400 mb-1.5"
                >
                  Where is this box going?
                </label>
                <input
                  id="dbd-meta-room"
                  list="dbd-room-suggestions"
                  value={room}
                  onChange={(e) => setRoom(e.target.value)}
                  placeholder="e.g. Spare room, Loft"
                  className="w-full bg-black border border-white/15 px-3 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-[#FFBA2E] focus:outline-none"
                />
                <datalist id="dbd-room-suggestions">
                  {ROOM_SUGGESTIONS.map((suggestion) => (
                    <option key={suggestion} value={suggestion} />
                  ))}
                </datalist>
              </div>

              <div>
                <label
                  htmlFor="dbd-meta-summary"
                  className="block text-xs font-mono uppercase tracking-wider text-neutral-400 mb-1.5"
                >
                  Short label summary
                </label>
                <input
                  id="dbd-meta-summary"
                  value={summary}
                  onChange={(e) => {
                    setSummaryManual(true)
                    summaryManualRef.current = true
                    setSummary(e.target.value)
                  }}
                  placeholder="e.g. cables + winter stuff"
                  className="w-full bg-black border border-white/15 px-3 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-[#FFBA2E] focus:outline-none"
                />
              </div>
            </div>

            {/* FOOTER */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/12 pt-5">
              <span className="text-xs font-mono text-neutral-400">
                Box {formatBoxNumber(nextNumber)} · packed today
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate(hasBoxes ? 'boxes' : 'landing')}
                  className="px-4 py-2.5 text-xs font-medium uppercase tracking-wider border border-white/20 text-neutral-300 hover:text-white hover:border-white/40"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={contents.length === 0}
                  onClick={sealBox}
                  className="px-6 py-2.5 text-xs font-semibold uppercase tracking-wider bg-[#FFBA2E] text-black hover:bg-[#ffd06b] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  Seal this box →
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* ═══════════════════════ BOX SAVED ═══════════════════════ */}
        {screen === 'box-saved' && selectedBox ? (
          <div className="mx-auto max-w-2xl px-4 sm:px-6 py-12 space-y-8 text-center">
            <div className="space-y-2">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#FFBA2E] bg-[#FFBA2E]/10 text-[#FFBA2E] text-xl font-bold">
                ✓
              </div>
              <h1 className="font-bebas text-4xl uppercase text-white">
                Sealed. You&apos;ll never lose it now.
              </h1>
              <p className="text-sm text-neutral-400">
                Print this label and tape it to the outside of Box{' '}
                {formatBoxNumber(selectedBox.number)}.
              </p>
            </div>

            <div className="text-left">
              <PrintableLabel box={selectedBox} />
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => triggerSingleLabelPrint(selectedBox)}
                className="px-6 py-2.5 bg-[#FFBA2E] text-black text-xs font-semibold uppercase tracking-wider hover:bg-[#ffd06b] transition-colors"
              >
                Print this label
              </button>
              <button
                type="button"
                onClick={startNewBox}
                className="px-5 py-2.5 border border-white/25 text-white text-xs font-semibold uppercase tracking-wider hover:border-[#FFBA2E] hover:text-[#FFBA2E] transition-colors"
              >
                + Log another box
              </button>
              <button
                type="button"
                onClick={() => navigate('search')}
                className="px-5 py-2.5 border border-white/25 text-neutral-300 text-xs font-semibold uppercase tracking-wider hover:text-white hover:border-white/50 transition-colors"
              >
                Search my boxes
              </button>
            </div>
          </div>
        ) : null}

        {/* ═══════════════════════ SEARCH ═══════════════════════ */}
        {screen === 'search' ? (
          <div className="mx-auto max-w-2xl px-4 sm:px-6 py-10 space-y-6">
            <div>
              <h1 className="font-bebas text-4xl uppercase text-white">Find what you packed</h1>
              <p className="mt-1 text-sm text-neutral-400">
                Search by item name, room, summary, or box number.
              </p>
            </div>

            <div className="relative">
              <input
                ref={searchInputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search e.g. charger, passport photos, loft, box 04…"
                aria-label="Search packed boxes"
                className="w-full bg-white/[0.03] border border-white/20 px-4 py-3.5 text-base text-white placeholder:text-neutral-500 focus:border-[#FFBA2E] focus:outline-none"
              />
            </div>

            {boxes.length === 0 ? (
              <div className="border border-white/12 p-10 text-center space-y-3">
                <h2 className="text-lg font-semibold text-white">No boxes yet</h2>
                <p className="text-sm text-neutral-400">
                  The moment you shove things in one, come back here.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={startNewBox}
                    className="px-6 py-2.5 bg-[#FFBA2E] text-black text-xs font-semibold uppercase tracking-wider hover:bg-[#ffd06b]"
                  >
                    Log your first box
                  </button>
                </div>
              </div>
            ) : !query.trim() ? (
              <div className="border border-white/12 p-10 text-center space-y-2">
                <p className="text-sm text-neutral-300">
                  Start typing what you&apos;re looking for.
                </p>
                <p className="text-xs text-neutral-500">
                  You have <strong className="text-white">{boxes.length}</strong>{' '}
                  {boxes.length === 1 ? 'box' : 'boxes'} logged, containing{' '}
                  <strong className="text-white">{totalItems}</strong> items.
                </p>
              </div>
            ) : searchResults.length === 0 ? (
              <div className="space-y-3">
                <p className="text-xs font-mono text-neutral-400">
                  No matches for &quot;{query.trim()}&quot; across {boxes.length}{' '}
                  {boxes.length === 1 ? 'box' : 'boxes'}.
                </p>
                <div className="border border-white/12 p-10 text-center">
                  <p className="text-sm text-neutral-300">
                    Try a different word — or maybe it&apos;s not in a box at all.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-xs font-mono text-neutral-400">
                  Found <strong className="text-white">{searchResults.length}</strong>{' '}
                  {searchResults.length === 1 ? 'match' : 'matches'} for &quot;{query.trim()}&quot;
                </p>
                {searchResults.map(({ box, hits }) => (
                  <button
                    key={box.id}
                    type="button"
                    onClick={() => openBox(box.id)}
                    className="w-full text-left border border-white/15 bg-white/[0.02] p-5 hover:border-[#FFBA2E] transition-colors space-y-3"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <span className="text-xs font-mono uppercase tracking-wider text-[#FFBA2E]">
                          Box {formatBoxNumber(box.number)}
                        </span>
                        <h2 className="mt-0.5 text-base font-semibold text-white">
                          {box.summary || 'Untitled box'}
                        </h2>
                      </div>
                      <span className="text-xs font-mono uppercase tracking-wider text-neutral-400 shrink-0">
                        {box.room || 'Unspecified'}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {box.contents.map((item, idx) => {
                        const isHit = hits.includes(item)
                        return (
                          <span
                            key={`${item}-${idx}`}
                            className={`px-2.5 py-1 text-xs border ${
                              isHit
                                ? 'border-[#FFBA2E] bg-[#FFBA2E]/15 text-[#FFBA2E] font-medium'
                                : 'border-white/10 bg-black text-neutral-400'
                            }`}
                          >
                            {item}
                          </span>
                        )
                      })}
                    </div>

                    <div className="text-xs text-neutral-500">
                      Packed {formatPackedDate(box.createdAt, 'month')} · {box.contents.length}{' '}
                      {box.contents.length === 1 ? 'item' : 'items'}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {/* ═══════════════════════ ALL BOXES ═══════════════════════ */}
        {screen === 'boxes' ? (
          <div className="mx-auto max-w-5xl px-4 sm:px-6 py-10 space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/12 pb-5">
              <div>
                <h1 className="font-bebas text-4xl uppercase text-white">All boxes</h1>
                <p className="mt-1 text-sm text-neutral-400">
                  {boxes.length} {boxes.length === 1 ? 'box' : 'boxes'} · {totalItems} items
                  indexed
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate('print-sheet')}
                  className="px-4 py-2 text-xs font-semibold uppercase tracking-wider border border-white/20 text-neutral-200 hover:border-[#FFBA2E] hover:text-[#FFBA2E] transition-colors"
                >
                  Print all labels {!isPaid ? '(Premium)' : ''}
                </button>
                <button
                  type="button"
                  onClick={exportManifest}
                  className="px-4 py-2 text-xs font-semibold uppercase tracking-wider border border-white/20 text-neutral-200 hover:border-[#FFBA2E] hover:text-[#FFBA2E] transition-colors"
                >
                  Export CSV {!isPaid ? '(Premium)' : ''}
                </button>
              </div>
            </div>

            {sortedBoxesNewest.length === 0 ? (
              <div className="border border-white/12 p-12 text-center space-y-3">
                <p className="text-sm text-neutral-300">No boxes yet.</p>
                <button
                  type="button"
                  onClick={startNewBox}
                  className="px-6 py-2.5 bg-[#FFBA2E] text-black text-xs font-semibold uppercase tracking-wider hover:bg-[#ffd06b]"
                >
                  Log your first box
                </button>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {sortedBoxesNewest.map((box) => (
                  <button
                    key={box.id}
                    type="button"
                    onClick={() => openBox(box.id)}
                    className="text-left border border-white/15 bg-white/[0.02] p-5 hover:border-[#FFBA2E] transition-colors flex flex-col justify-between"
                  >
                    <div>
                      <div className="font-mono text-3xl font-bold text-[#FFBA2E]">
                        {formatBoxNumber(box.number)}
                      </div>
                      <div className="mt-2 text-xs font-mono uppercase tracking-wider text-neutral-400">
                        {box.room || 'Unspecified'}
                      </div>
                      <div className="mt-1 text-base font-semibold text-white">
                        {box.summary || 'Untitled'}
                      </div>
                    </div>
                    <div className="mt-4 pt-3 border-t border-white/10 text-xs text-neutral-500">
                      {box.contents.length} {box.contents.length === 1 ? 'item' : 'items'} · packed{' '}
                      {formatPackedDate(box.createdAt, 'short')}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {/* ═══════════════════════ BOX DETAIL ═══════════════════════ */}
        {screen === 'box-detail' && selectedBox ? (
          <div className="mx-auto max-w-5xl px-4 sm:px-6 py-10 space-y-6">
            <button
              type="button"
              onClick={() => navigate('boxes')}
              className="text-xs font-mono uppercase tracking-wider text-neutral-400 hover:text-[#FFBA2E]"
            >
              ← Back to all boxes
            </button>

            <div className="grid gap-8 md:grid-cols-2 items-start">
              <div className="space-y-5">
                {selectedBox.photoDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={selectedBox.photoDataUrl}
                    alt={`Box ${formatBoxNumber(selectedBox.number)} contents`}
                    className="w-full max-h-72 object-cover border border-white/15"
                  />
                ) : (
                  <div className="border border-white/12 bg-white/[0.02] p-8 text-center text-xs text-neutral-500">
                    No photo saved
                    {!isPaid ? (
                      <div className="mt-1 text-[11px] text-neutral-600">
                        Upgrade to keep photo attachments
                      </div>
                    ) : null}
                  </div>
                )}

                <PrintableLabel box={selectedBox} />
              </div>

              <div className="border border-white/15 bg-white/[0.02] p-6 space-y-5">
                <div>
                  <h1 className="font-bebas text-4xl uppercase text-white">
                    Box {formatBoxNumber(selectedBox.number)}
                  </h1>
                  <p className="mt-1 text-base text-neutral-200">
                    {selectedBox.summary || 'Untitled box'}{' '}
                    <span className="text-neutral-500">· {selectedBox.room}</span>
                  </p>
                  <p className="mt-1 text-xs text-neutral-500">
                    Packed {formatPackedDate(selectedBox.createdAt, 'long')}
                  </p>
                </div>

                <div className="border-t border-white/12 pt-4">
                  <h2 className="text-xs font-mono uppercase tracking-wider text-neutral-400 mb-3">
                    Contents ({selectedBox.contents.length})
                  </h2>
                  <ul className="space-y-2 text-sm text-neutral-200">
                    {selectedBox.contents.map((item, idx) => (
                      <li
                        key={`${item}-${idx}`}
                        className="border-b border-white/5 pb-1.5 last:border-b-0"
                      >
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => triggerSingleLabelPrint(selectedBox)}
                    className="px-5 py-2.5 bg-[#FFBA2E] text-black text-xs font-semibold uppercase tracking-wider hover:bg-[#ffd06b] transition-colors"
                  >
                    Print label
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingDeleteId(selectedBox.id)}
                    className="px-4 py-2.5 border border-red-500/40 text-red-400 text-xs font-semibold uppercase tracking-wider hover:bg-red-500/10 transition-colors"
                  >
                    Delete box
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {/* ═══════════════════════ PRINT SHEET (PREMIUM) ═══════════════════════ */}
        {screen === 'print-sheet' ? (
          <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10 space-y-6">
            <div className="dbd-no-print flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-bebas text-3xl uppercase text-white">A4 label sheet</h1>
                <p className="text-xs text-neutral-400">
                  Prints cleanly on white A4 paper with app chrome hidden.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate('boxes')}
                  className="px-4 py-2 text-xs font-semibold uppercase tracking-wider border border-white/20 text-neutral-300 hover:text-white"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-5 py-2 bg-[#FFBA2E] text-black text-xs font-semibold uppercase tracking-wider hover:bg-[#ffd06b]"
                >
                  Print sheet
                </button>
              </div>
            </div>

            {sortedBoxesAscending.length === 0 ? (
              <div className="border border-white/12 p-10 text-center text-sm text-neutral-400">
                No boxes to print.
              </div>
            ) : (
              <div className="dbd-a4-sheet bg-white p-6 sm:p-8 border border-white/20">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {sortedBoxesAscending.map((box) => (
                    <PrintableLabel key={box.id} box={box} sheet />
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : null}

        {/* ═══════════════════════ UPGRADE MODAL ═══════════════════════ */}
        {upgradeOpen ? (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="dbd-upgrade-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setUpgradeOpen(false)
            }}
            className="dbd-no-print fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          >
            <div className="w-full max-w-md border border-[#FFBA2E]/50 bg-[#0d0d10] p-6 space-y-5">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#FFBA2E]">
                  Doom Box Decoder · Premium
                </span>
                <h2
                  id="dbd-upgrade-title"
                  className="mt-2 font-bebas text-3xl uppercase text-white"
                >
                  Unlock unlimited boxes
                </h2>
                <p className="mt-1 text-sm text-neutral-400">
                  Free includes {FREE_LIMIT} boxes. Premium unlocks unlimited boxes, saved photo
                  attachments, A4 label sheets, and CSV manifest export.
                </p>
              </div>
              <ul className="space-y-1.5 text-sm text-neutral-200">
                <li>• Unlimited boxes</li>
                <li>• Photo attachments kept on every box</li>
                <li>• Full A4 printable label sheets</li>
                <li>• CSV manifest export</li>
              </ul>
              <p className="text-xs text-neutral-500">
                Local preview mode: clicking below unlocks Premium features in this browser with no
                payment taken.
              </p>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setUpgradeOpen(false)}
                  className="px-4 py-2 text-xs font-semibold uppercase tracking-wider border border-white/20 text-neutral-300 hover:text-white"
                >
                  Not now
                </button>
                <button
                  type="button"
                  onClick={activatePremium}
                  className="px-5 py-2 bg-[#FFBA2E] text-black text-xs font-semibold uppercase tracking-wider hover:bg-[#ffd06b]"
                >
                  Unlock preview
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* ═══════════════════════ DELETE CONFIRM MODAL ═══════════════════════ */}
        {pendingDeleteId ? (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="dbd-delete-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setPendingDeleteId(null)
            }}
            className="dbd-no-print fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          >
            <div className="w-full max-w-md border border-white/20 bg-[#0d0d10] p-6 space-y-4">
              <h2 id="dbd-delete-title" className="font-bebas text-3xl uppercase text-white">
                Delete this box?
              </h2>
              <p className="text-sm text-neutral-300">
                This removes it from your search. The physical box is your problem.
              </p>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setPendingDeleteId(null)}
                  className="px-4 py-2 text-xs font-semibold uppercase tracking-wider border border-white/20 text-neutral-300 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmDelete}
                  className="px-5 py-2 bg-red-600 text-white text-xs font-semibold uppercase tracking-wider hover:bg-red-500"
                >
                  Delete box
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* ═══════════════════════ TOAST ═══════════════════════ */}
        {toast ? (
          <div
            role="status"
            aria-live="polite"
            className="dbd-no-print fixed bottom-5 left-1/2 -translate-x-1/2 z-50 border border-[#FFBA2E]/50 bg-[#111114] px-4 py-2.5 text-xs font-medium text-white shadow-xl"
          >
            {toast}
          </div>
        ) : null}
      </div>
    </StandaloneToolShell>
  )
}
