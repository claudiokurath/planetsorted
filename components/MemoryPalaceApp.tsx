'use client'

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { StandaloneToolShell } from '@/components/StandaloneToolShell'
import {
  DEFAULT_INTERVAL_DAYS,
  DEFAULT_SCALE,
  DEFAULT_STRENGTH,
  EXAMPLE_CONCEPTS,
  LOCI_PER_ROOM,
  MASTERED_STREAK,
  MAX_ASSOCIATION_LENGTH,
  MAX_INTERVAL_DAYS,
  MAX_SCALE,
  MAX_STRENGTH,
  MIN_INTERVAL_DAYS,
  MIN_SCALE,
  MIN_STRENGTH,
  STORAGE_KEY,
  applyItemReview,
  createPalace,
  deriveStrength,
  getLocations,
  groupItemsByRoom,
  isItemDue,
  parseConcepts,
  parseCustomLocations,
  parseSavedPalace,
  sanitizeAssociationText,
  summarizePalace,
  validatePalaceInput,
  type MemoryPalace,
  type PalaceItem,
} from '@/lib/memoryPalace'

interface NavigatorWithXR {
  xr?: {
    isSessionSupported?: (mode: string) => Promise<boolean>
  }
}

const DEFAULT_XR_NOTE =
  'Opens the recall walkthrough fullscreen. No WebXR headset detected; true VR/AR is not implemented here.'
const DETECTED_XR_NOTE =
  'A WebXR-capable device was detected, but true VR rendering is not implemented. This option opens a fullscreen walkthrough.'

let cachedPalace: MemoryPalace | null | undefined = undefined
const palaceListeners = new Set<() => void>()

function readSavedPalaceSnapshot(): MemoryPalace | null {
  if (typeof window === 'undefined') return null
  if (cachedPalace !== undefined) return cachedPalace
  try {
    cachedPalace = parseSavedPalace(window.localStorage.getItem(STORAGE_KEY))
  } catch {
    cachedPalace = null
  }
  return cachedPalace
}

function getServerPalaceSnapshot(): MemoryPalace | null {
  return null
}

function subscribeSavedPalace(listener: () => void): () => void {
  palaceListeners.add(listener)
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) {
      cachedPalace = undefined
      listener()
    }
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage)
  }
  return () => {
    palaceListeners.delete(listener)
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage)
    }
  }
}

function persistPalace(next: MemoryPalace | null): boolean {
  cachedPalace = next
  let saved = true
  try {
    if (next) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } else {
      window.localStorage.removeItem(STORAGE_KEY)
    }
  } catch {
    saved = false
  }
  for (const listener of palaceListeners) listener()
  return saved
}

const METHOD_STEPS = [
  {
    num: '01',
    title: 'Pick a familiar route',
    body: 'Use the built-in 10-room house (40 loci) or paste your own real rooms and objects in walking order.',
  },
  {
    num: '02',
    title: 'Anchor each concept',
    body: 'Every concept gets a numbered location and a vivid scene template scaled to your chosen sensory strength.',
  },
  {
    num: '03',
    title: 'Make the image yours',
    body: 'Edit any scene inline so it matches something strange, concrete, or personal to your own brain.',
  },
  {
    num: '04',
    title: 'Walk and retrieve',
    body: 'Switch to recall mode to hide the concepts, picture each stop first, then reveal and grade your recall.',
  },
] as const

const REVIEW_RULES = [
  {
    label: 'First success',
    value: 'Base interval (1–30 days)',
    detail: 'Use 1–3 days for unfamiliar material, or 7 days for concepts you already half-know.',
  },
  {
    label: 'Further successes',
    value: 'Doubles each streak (max 180d)',
    detail: 'With a 7-day base: 7 → 14 → 28 → 56 → 112 → 180 days. Marked mastered at 3+ in a row.',
  },
  {
    label: 'Missed concept',
    value: 'Returns in 1 day (streak resets)',
    detail: 'A simple rule-of-thumb schedule — honest and transparent, not a black-box adaptive algorithm.',
  },
] as const

function formatShortDate(iso: string): string {
  const parsed = Date.parse(iso)
  if (!Number.isFinite(parsed)) return 'Scheduled'
  return new Date(parsed).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  })
}

export function MemoryPalaceApp() {
  const palace = useSyncExternalStore(
    subscribeSavedPalace,
    readSavedPalaceSnapshot,
    getServerPalaceSnapshot
  )

  const [scale, setScale] = useState<number>(DEFAULT_SCALE)
  const [strength, setStrength] = useState<number>(DEFAULT_STRENGTH)
  const [intervalInput, setIntervalInput] = useState<string>(String(DEFAULT_INTERVAL_DAYS))
  const [immersive, setImmersive] = useState<boolean>(false)
  const [keywordsText, setKeywordsText] = useState<string>('')
  const [customLocationsText, setCustomLocationsText] = useState<string>('')
  const [xrHelpText, setXrHelpText] = useState<string>(DEFAULT_XR_NOTE)

  const [recallMode, setRecallMode] = useState<boolean>(false)
  const [dueOnly, setDueOnly] = useState<boolean>(false)
  const [revealedIds, setRevealedIds] = useState<Set<string>>(() => new Set())
  const [gradedIds, setGradedIds] = useState<Set<string>>(() => new Set())

  const [editingItemId, setEditingItemId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState<string>('')
  const [confirmReplace, setConfirmReplace] = useState<boolean>(false)
  const [statusMessage, setStatusMessage] = useState<string>('')

  const appContainerRef = useRef<HTMLDivElement | null>(null)
  const [formDirty, setFormDirty] = useState<boolean>(false)

  // Detect optional WebXR capability asynchronously without blocking render.
  useEffect(() => {
    let active = true
    const nav = typeof navigator !== 'undefined' ? (navigator as unknown as NavigatorWithXR) : null
    if (!nav?.xr?.isSessionSupported) return
    nav.xr
      .isSessionSupported('immersive-vr')
      .then((supported) => {
        if (active && supported) {
          setXrHelpText(DETECTED_XR_NOTE)
        }
      })
      .catch(() => {
        // Keep default note when XR check is unavailable or blocked.
      })
    return () => {
      active = false
    }
  }, [])

  // Sync form controls from a saved palace until the user edits any field.
  const effectiveScale = formDirty ? scale : (palace?.scale ?? scale)
  const effectiveStrength = formDirty ? strength : (palace?.strength ?? strength)
  const effectiveInterval = formDirty
    ? intervalInput
    : palace
      ? String(palace.baseIntervalDays)
      : intervalInput
  const effectiveImmersive = formDirty ? immersive : (palace?.immersive ?? immersive)
  const effectiveCustomLocations = formDirty
    ? customLocationsText
    : (palace?.customLocations ?? customLocationsText)
  const effectiveKeywords = formDirty
    ? keywordsText
    : palace
      ? palace.items.map((item) => item.concept).join('\n')
      : keywordsText

  const markFormDirty = () => {
    if (!formDirty) {
      setFormDirty(true)
      if (palace) {
        setScale(palace.scale)
        setStrength(palace.strength)
        setIntervalInput(String(palace.baseIntervalDays))
        setImmersive(palace.immersive)
        setCustomLocationsText(palace.customLocations)
        setKeywordsText(palace.items.map((item) => item.concept).join('\n'))
      }
    }
  }

  const derived = useMemo(() => deriveStrength(effectiveStrength), [effectiveStrength])
  const parsedConcepts = useMemo(() => parseConcepts(effectiveKeywords), [effectiveKeywords])
  const parsedCustomLocations = useMemo(
    () => parseCustomLocations(effectiveCustomLocations),
    [effectiveCustomLocations]
  )
  const capacity =
    parsedCustomLocations.length > 0
      ? parsedCustomLocations.length
      : effectiveScale * LOCI_PER_ROOM

  const summary = useMemo(() => (palace ? summarizePalace(palace) : null), [palace])
  const roomGroups = useMemo(
    () => (palace ? groupItemsByRoom(palace.items, dueOnly) : []),
    [palace, dueOnly]
  )

  const commitBuildPalace = () => {
    const locations = getLocations(effectiveScale, effectiveCustomLocations)
    const parsedInterval = Number(effectiveInterval)
    const validation = validatePalaceInput({
      concepts: parsedConcepts,
      locations,
      baseIntervalDays: parsedInterval,
    })

    if (!validation.ok) {
      setStatusMessage(validation.error ?? 'Check your inputs and try again.')
      setConfirmReplace(false)
      return
    }

    const nextPalace = createPalace({
      concepts: parsedConcepts,
      scale: effectiveScale,
      strength: effectiveStrength,
      baseIntervalDays: parsedInterval,
      immersive: effectiveImmersive,
      customLocations: effectiveCustomLocations,
    })

    const saved = persistPalace(nextPalace)
    setRecallMode(false)
    setDueOnly(false)
    setRevealedIds(new Set())
    setGradedIds(new Set())
    setEditingItemId(null)
    setConfirmReplace(false)
    setStatusMessage(
      saved
        ? 'Palace built and saved locally. Study the route, then try recall mode.'
        : 'Palace built, but browser saving is unavailable. Export JSON to keep a backup.'
    )
  }

  const handleBuildClick = () => {
    const locations = getLocations(effectiveScale, effectiveCustomLocations)
    const parsedInterval = Number(effectiveInterval)
    const validation = validatePalaceInput({
      concepts: parsedConcepts,
      locations,
      baseIntervalDays: parsedInterval,
    })

    if (!validation.ok) {
      setStatusMessage(validation.error ?? 'Check your inputs and try again.')
      return
    }

    if (palace && !confirmReplace) {
      setConfirmReplace(true)
      setStatusMessage('Confirm below to replace your current palace and its review progress.')
      return
    }

    commitBuildPalace()
  }

  const handleToggleRecall = async () => {
    if (!palace) {
      setStatusMessage('Build a palace first.')
      return
    }
    const nextRecall = !recallMode
    setRecallMode(nextRecall)
    setRevealedIds(new Set())
    setGradedIds(new Set())
    setEditingItemId(null)

    try {
      if (
        nextRecall &&
        effectiveImmersive &&
        appContainerRef.current?.requestFullscreen &&
        !document.fullscreenElement
      ) {
        await appContainerRef.current.requestFullscreen()
      } else if (!nextRecall && document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen()
      }
    } catch {
      setStatusMessage('Fullscreen could not be started; continuing in the normal view.')
    }
  }

  const handleToggleImmersive = (checked: boolean) => {
    markFormDirty()
    setImmersive(checked)
    if (palace) {
      persistPalace({ ...palace, immersive: checked })
    }
  }

  const handleReveal = (itemId: string) => {
    setRevealedIds((prev) => {
      const next = new Set(prev)
      next.add(itemId)
      return next
    })
  }

  const handleReview = (item: PalaceItem, remembered: boolean) => {
    if (!palace || gradedIds.has(item.id)) return
    const { updated, nextDays } = applyItemReview(item, palace.baseIntervalDays, remembered)
    const nextPalace: MemoryPalace = {
      ...palace,
      items: palace.items.map((entry) => (entry.id === item.id ? updated : entry)),
    }
    const saved = persistPalace(nextPalace)
    setGradedIds((prev) => {
      const next = new Set(prev)
      next.add(item.id)
      return next
    })
    setStatusMessage(
      saved
        ? `Review saved for “${item.concept}”. Next review in ${nextDays} day${nextDays === 1 ? '' : 's'}.`
        : 'Browser saving is unavailable. Export JSON to keep a backup.'
    )
  }

  const handleStartEdit = (item: PalaceItem) => {
    setEditingItemId(item.id)
    setEditDraft(item.association)
  }

  const handleSaveEdit = (itemId: string) => {
    if (!palace) return
    const cleaned = sanitizeAssociationText(editDraft)
    if (!cleaned) {
      setStatusMessage('Image description cannot be empty.')
      return
    }
    const nextPalace: MemoryPalace = {
      ...palace,
      items: palace.items.map((entry) =>
        entry.id === itemId ? { ...entry, association: cleaned } : entry
      ),
    }
    const saved = persistPalace(nextPalace)
    setEditingItemId(null)
    setEditDraft('')
    setStatusMessage(
      saved
        ? 'Custom image saved to your route.'
        : 'Updated for this session, but browser saving is unavailable.'
    )
  }

  const handleExportJson = () => {
    if (!palace) {
      setStatusMessage('Build a palace before exporting.')
      return
    }
    const blob = new Blob([JSON.stringify(palace, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'memory-palace.json'
    document.body.append(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    setStatusMessage('Exported memory-palace.json.')
  }

  const handleLoadExamples = () => {
    markFormDirty()
    setKeywordsText(EXAMPLE_CONCEPTS.join(', '))
    setConfirmReplace(false)
    setStatusMessage(`Loaded ${EXAMPLE_CONCEPTS.length} example concepts. Click Build palace to generate your route.`)
  }

  return (
    <StandaloneToolShell title="The Memory Palace Builder" category="Mind">
      <style>{`
        .mp-fullscreen-root:fullscreen {
          overflow-y: auto;
          background: #000;
          padding: 24px 0;
        }
        @media (prefers-reduced-motion: reduce) {
          .mp-motion {
            transition: none !important;
            animation: none !important;
          }
        }
      `}</style>

      <div ref={appContainerRef} className="mp-fullscreen-root min-h-screen bg-black text-[#F2F2F2]">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 py-12 sm:py-16 space-y-16">
          {/* ═══════════════════════ HERO ═══════════════════════ */}
          <section className="grid gap-10 lg:grid-cols-12 items-center">
            <div className="lg:col-span-7 space-y-5">
              <span className="sor7ed-pill">Mind · Spatial Memory Tool</span>
              <h1 className="font-bebas text-5xl sm:text-6xl uppercase tracking-wide text-white leading-[1.05]">
                Build a route.{' '}
                <span className="text-[#FFBA2E]">Place the image.</span> Recall on demand.
              </h1>
              <p className="text-base sm:text-lg text-neutral-300 max-w-xl">
                Build a personalised memory palace by linking what you want to remember to vivid
                images along an imagined route. Study the stops in order, hide the answers, and
                practise retrieving them.
              </p>

              <div className="grid grid-cols-3 gap-4 pt-2 max-w-md">
                <div className="border border-white/12 bg-white/[0.02] p-4">
                  <p className="font-bebas text-3xl text-white">
                    4–40
                  </p>
                  <p className="text-xs text-neutral-400 mt-1">built-in loci</p>
                </div>
                <div className="border border-white/12 bg-white/[0.02] p-4">
                  <p className="font-bebas text-3xl text-white">
                    1–4
                  </p>
                  <p className="text-xs text-neutral-400 mt-1">sensory layers</p>
                </div>
                <div className="border border-white/12 bg-white/[0.02] p-4">
                  <p className="font-bebas text-3xl text-white">
                    1–180<span className="text-base text-[#FFBA2E] ml-1">d</span>
                  </p>
                  <p className="text-xs text-neutral-400 mt-1">review schedule</p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 border border-white/15 bg-white/[0.02] p-6 space-y-4">
              <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#FFBA2E]">
                Tool Scope
              </p>
              <p className="text-sm text-neutral-300">
                A memory palace is one learning option — notes are not cheating. Everything here
                runs locally in your browser with zero accounts or network calls.
              </p>
              <ul className="space-y-2 text-xs text-neutral-400 border-t border-white/10 pt-4">
                <li>• Scene suggestions use editable templates, not an AI model.</li>
                <li>• Review intervals follow a simple doubling rule (not an adaptive algorithm).</li>
                <li>• Immersive mode opens a fullscreen walkthrough; true 3D VR/AR is not built here.</li>
                <li>• Saves in your browser — export JSON anytime to keep a backup.</li>
              </ul>
              <a
                href="#builder"
                className="inline-flex min-h-11 items-center justify-center w-full bg-[#FFBA2E] text-black text-xs font-semibold uppercase tracking-wider hover:bg-[#ffd06b] transition-colors mp-motion"
              >
                Build your palace ↓
              </a>
            </div>
          </section>

          {/* ═══════════════════════ BUILDER ═══════════════════════ */}
          <section
            id="builder"
            aria-labelledby="builder-heading"
            className="border-t border-white/12 pt-12 space-y-6"
          >
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-2xl">
                <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#FFBA2E]">
                  Step 1 · Configure Route
                </p>
                <h2
                  id="builder-heading"
                  className="mt-2 font-bebas text-4xl uppercase text-white"
                >
                  Build your palace
                </h2>
                <p className="mt-2 text-sm text-neutral-400">
                  Set your room count, sensory intensity, and review cadence, then enter the
                  concepts you want to anchor.
                </p>
              </div>
              <button
                type="button"
                onClick={handleLoadExamples}
                className="min-h-11 border border-white/25 bg-white/[0.03] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:border-[#FFBA2E] hover:text-[#FFBA2E] transition-colors mp-motion"
              >
                Load example concepts
              </button>
            </div>

            <div className="border border-white/15 bg-white/[0.02] p-6 sm:p-8 space-y-6">
              <div className="grid gap-6 sm:grid-cols-2">
                {/* Palace Scale */}
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <label htmlFor="mp-scale" className="text-sm font-semibold text-white">
                      Palace scale
                    </label>
                    <output htmlFor="mp-scale" className="font-mono text-sm text-[#FFBA2E]">
                      {effectiveScale} / {MAX_SCALE}
                    </output>
                  </div>
                  <input
                    id="mp-scale"
                    type="range"
                    min={MIN_SCALE}
                    max={MAX_SCALE}
                    step={1}
                    value={effectiveScale}
                    onChange={(e) => {
                      markFormDirty()
                      setScale(Number(e.target.value))
                    }}
                    aria-describedby="mp-scale-help"
                    className="w-full"
                  />
                  <p id="mp-scale-help" className="text-xs text-neutral-400">
                    {parsedCustomLocations.length > 0
                      ? `${parsedCustomLocations.length} of your own locations (scale is ignored).`
                      : `${effectiveScale} room${effectiveScale === 1 ? '' : 's'} × ${LOCI_PER_ROOM} = ${capacity} memory locations.`}
                  </p>
                </div>

                {/* Association Strength */}
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <label htmlFor="mp-strength" className="text-sm font-semibold text-white">
                      Association strength
                    </label>
                    <output htmlFor="mp-strength" className="font-mono text-sm text-[#FFBA2E]">
                      {effectiveStrength} / {MAX_STRENGTH}
                    </output>
                  </div>
                  <input
                    id="mp-strength"
                    type="range"
                    min={MIN_STRENGTH}
                    max={MAX_STRENGTH}
                    step={1}
                    value={effectiveStrength}
                    onChange={(e) => {
                      markFormDirty()
                      setStrength(Number(e.target.value))
                    }}
                    aria-describedby="mp-strength-help"
                    className="w-full"
                  />
                  <p id="mp-strength-help" className="text-xs text-neutral-400">
                    Intensity score {derived.intensity}; {derived.layers} sensory layer
                    {derived.layers === 1 ? '' : 's'} per image.
                  </p>
                </div>

                {/* Repetition Interval */}
                <div className="space-y-2">
                  <label htmlFor="mp-interval" className="block text-sm font-semibold text-white">
                    Repetition interval (days)
                  </label>
                  <input
                    id="mp-interval"
                    type="number"
                    min={MIN_INTERVAL_DAYS}
                    max={MAX_INTERVAL_DAYS}
                    step={1}
                    value={effectiveInterval}
                    onChange={(e) => {
                      markFormDirty()
                      setIntervalInput(e.target.value)
                    }}
                    aria-describedby="mp-interval-help"
                    className="w-full px-3 py-2"
                  />
                  <p id="mp-interval-help" className="text-xs text-neutral-400">
                    Days until the next review after your first success. Doubles with each further
                    success; missed items return in 1 day. Use 1–3 for unfamiliar material.
                  </p>
                </div>

                {/* Immersive Walkthrough */}
                <div className="space-y-2">
                  <label
                    htmlFor="mp-vr"
                    className="flex items-center gap-3 text-sm font-semibold text-white cursor-pointer pt-1"
                  >
                    <input
                      id="mp-vr"
                      type="checkbox"
                      checked={effectiveImmersive}
                      onChange={(e) => handleToggleImmersive(e.target.checked)}
                      aria-describedby="mp-vr-help"
                      className="h-5 w-5 accent-[#FFBA2E]"
                    />
                    Immersive walkthrough (fullscreen)
                  </label>
                  <p id="mp-vr-help" className="text-xs text-neutral-400">
                    {xrHelpText}
                  </p>
                </div>
              </div>

              {/* Keywords */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <label htmlFor="mp-keywords" className="text-sm font-semibold text-white">
                    Keywords / concepts to memorize
                  </label>
                  <span className="font-mono text-xs text-[#FFBA2E]">
                    {parsedConcepts.length} / {capacity} locations used
                  </span>
                </div>
                <textarea
                  id="mp-keywords"
                  rows={4}
                  value={effectiveKeywords}
                  onChange={(e) => {
                    markFormDirty()
                    setKeywordsText(e.target.value)
                  }}
                  placeholder="Photosynthesis, mitochondria, osmosis"
                  aria-describedby="mp-keywords-help"
                  className="w-full p-3"
                />
                <p id="mp-keywords-help" className="text-xs text-neutral-400">
                  Separate concepts with commas, semicolons, or new lines. Duplicates are removed
                  automatically.
                </p>
              </div>

              {/* Custom Locations */}
              <details className="border border-white/12 bg-white/[0.015] p-4">
                <summary className="cursor-pointer text-sm font-semibold text-white">
                  Use your own locations (recommended)
                </summary>
                <div className="mt-4 space-y-2">
                  <label htmlFor="mp-custom" className="block text-sm font-medium text-neutral-200">
                    One location per line, in walking order
                  </label>
                  <textarea
                    id="mp-custom"
                    rows={4}
                    value={effectiveCustomLocations}
                    onChange={(e) => {
                      markFormDirty()
                      setCustomLocationsText(e.target.value)
                    }}
                    placeholder={'Front door\nHallway mirror\nKitchen kettle\nBedroom window'}
                    aria-describedby="mp-custom-help"
                    className="w-full p-3"
                  />
                  <p id="mp-custom-help" className="text-xs text-neutral-400">
                    A familiar real place makes a stronger palace. If you fill this in, it replaces
                    the built-in rooms and the scale slider no longer sets capacity.
                  </p>
                </div>
              </details>

              {/* Inline replace confirmation */}
              {confirmReplace && (
                <div className="border border-[#FFBA2E]/50 bg-[#FFBA2E]/10 p-4 flex flex-wrap items-center justify-between gap-4">
                  <p className="text-sm text-white">
                    Replace your current palace and reset its review progress?
                  </p>
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={commitBuildPalace}
                      className="min-h-10 bg-[#FFBA2E] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-black hover:bg-[#ffd06b]"
                    >
                      Yes, replace palace
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmReplace(false)
                        setStatusMessage('Kept your current palace.')
                      }}
                      className="min-h-10 border border-white/25 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:border-white"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button type="button" data-tool-primary onClick={handleBuildClick}>
                  Build palace
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="min-h-[52px] border border-white/25 bg-white/[0.03] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-white hover:border-[#FFBA2E] hover:text-[#FFBA2E] transition-colors mp-motion"
                >
                  Export JSON
                </button>
              </div>

              <p role="status" aria-live="polite" className="min-h-[1.5rem] text-sm text-[#FFBA2E]">
                {statusMessage}
              </p>
            </div>
          </section>

          {/* ═══════════════════════ MEMORY ROUTE ═══════════════════════ */}
          <section
            id="route"
            aria-labelledby="route-heading"
            className="border-t border-white/12 pt-12 space-y-6"
          >
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-2">
                <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#FFBA2E]">
                  Step 2 · Study &amp; Recall
                </p>
                <h2 id="route-heading" className="font-bebas text-4xl uppercase text-white">
                  Your memory route
                </h2>
                <p className="text-sm text-neutral-300">
                  {summary ? (
                    <>
                      <strong className="text-white">{summary.total}</strong> concept
                      {summary.total === 1 ? '' : 's'} ·{' '}
                      <strong className="text-[#FFBA2E]">{summary.dueCount}</strong> due ·{' '}
                      <strong className="text-white">{summary.masteredCount}</strong> recalled{' '}
                      {MASTERED_STREAK}+ times in a row.{' '}
                      {recallMode
                        ? 'Picture each location and recall its concept before revealing it.'
                        : 'Study the locations in their numbered order.'}
                    </>
                  ) : (
                    'Build a palace above to generate your numbered route.'
                  )}
                </p>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handleToggleRecall}
                  className={
                    recallMode
                      ? 'min-h-11 bg-[#FFBA2E] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-black hover:bg-[#ffd06b] transition-colors mp-motion'
                      : 'min-h-11 border border-white/25 bg-white/[0.03] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:border-[#FFBA2E] hover:text-[#FFBA2E] transition-colors mp-motion'
                  }
                >
                  {recallMode ? 'Return to study mode' : 'Start recall mode'}
                </button>
                <button
                  type="button"
                  onClick={() => setDueOnly((prev) => !prev)}
                  className={
                    dueOnly
                      ? 'min-h-11 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-wider text-black'
                      : 'min-h-11 border border-white/25 bg-white/[0.03] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:border-[#FFBA2E] hover:text-[#FFBA2E] transition-colors mp-motion'
                  }
                >
                  {dueOnly ? 'Show entire route' : 'Show due only'}
                </button>
              </div>
            </div>

            {!palace ? (
              <div className="border border-dashed border-white/20 bg-white/[0.015] p-8 text-center space-y-3">
                <p className="text-sm text-neutral-300">
                  No palace built yet. Enter your concepts above (or load the biology example) and
                  press <strong className="text-white">Build palace</strong>.
                </p>
              </div>
            ) : dueOnly && roomGroups.length === 0 ? (
              <div className="border border-white/15 bg-white/[0.02] p-8 text-center space-y-2">
                <p className="text-base font-semibold text-white">Nothing is due right now.</p>
                <p className="text-sm text-neutral-400">
                  Your next reviews are scheduled. Switch back to the full route to keep browsing.
                </p>
              </div>
            ) : (
              <div className="space-y-10">
                {roomGroups.map((group) => (
                  <div key={group.room} className="space-y-4">
                    <div className="flex items-center justify-between border-b border-white/12 pb-2">
                      <h3 className="font-bebas text-2xl uppercase tracking-wide text-white">
                        {group.room}
                      </h3>
                      <span className="font-mono text-xs uppercase tracking-wider text-neutral-400">
                        {group.items.length} stop{group.items.length === 1 ? '' : 's'}
                      </span>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      {group.items.map(({ item, routeIndex }) => {
                        const due = isItemDue(item)
                        const isRevealed = revealedIds.has(item.id)
                        const isGraded = gradedIds.has(item.id)
                        const hideAnswer = recallMode && !isRevealed
                        const isEditing = editingItemId === item.id

                        return (
                          <article
                            key={item.id}
                            className="border border-white/15 bg-white/[0.02] p-5 flex flex-col justify-between gap-4"
                          >
                            <div className="space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <h4 className="font-bebas text-xl uppercase tracking-wide text-white">
                                  {routeIndex}. {item.location}
                                </h4>
                                <div className="flex items-center gap-2">
                                  {item.streak > 0 && (
                                    <span className="font-mono text-[11px] uppercase tracking-wider border border-white/15 px-2 py-0.5 text-neutral-300">
                                      Streak {item.streak}
                                    </span>
                                  )}
                                  <span
                                    className={
                                      due
                                        ? 'font-mono text-[11px] uppercase tracking-wider bg-[#FFBA2E] text-black font-semibold px-2 py-0.5'
                                        : 'font-mono text-[11px] uppercase tracking-wider border border-white/20 text-neutral-300 px-2 py-0.5'
                                    }
                                  >
                                    {due ? 'Due now' : `Review ${formatShortDate(item.dueAt)}`}
                                  </span>
                                </div>
                              </div>

                              {hideAnswer ? (
                                <p className="text-sm text-neutral-400 italic py-2">
                                  What is stored here? Picture the {item.location.toLowerCase()}{' '}
                                  first.
                                </p>
                              ) : isEditing ? (
                                <div className="space-y-2">
                                  <p className="text-base font-semibold text-[#FFBA2E]">
                                    {item.concept}
                                  </p>
                                  <label
                                    htmlFor={`edit-${item.id}`}
                                    className="block text-xs text-neutral-400"
                                  >
                                    Rewrite this image so it feels personal (max{' '}
                                    {MAX_ASSOCIATION_LENGTH} chars):
                                  </label>
                                  <textarea
                                    id={`edit-${item.id}`}
                                    rows={4}
                                    maxLength={MAX_ASSOCIATION_LENGTH}
                                    value={editDraft}
                                    onChange={(e) => setEditDraft(e.target.value)}
                                    className="w-full p-2.5 text-sm"
                                  />
                                </div>
                              ) : (
                                <div className="space-y-2">
                                  <p className="text-base font-semibold text-[#FFBA2E]">
                                    {item.concept}
                                  </p>
                                  <p className="text-sm text-neutral-300 leading-relaxed">
                                    {item.association}
                                  </p>
                                </div>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                              {recallMode ? (
                                !isRevealed ? (
                                  <button
                                    type="button"
                                    onClick={() => handleReveal(item.id)}
                                    className="min-h-10 border border-white/25 bg-white/[0.04] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:border-[#FFBA2E] hover:text-[#FFBA2E]"
                                  >
                                    Reveal answer
                                  </button>
                                ) : isGraded ? (
                                  <p className="text-xs font-mono uppercase tracking-wider text-neutral-400">
                                    Review recorded for this session.
                                  </p>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleReview(item, false)}
                                      className="min-h-10 border border-white/25 bg-white/[0.03] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:border-white"
                                    >
                                      Missed it
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleReview(item, true)}
                                      className="min-h-10 bg-[#FFBA2E] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-black hover:bg-[#ffd06b]"
                                    >
                                      Remembered
                                    </button>
                                  </>
                                )
                              ) : isEditing ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleSaveEdit(item.id)}
                                    className="min-h-10 bg-[#FFBA2E] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-black hover:bg-[#ffd06b]"
                                  >
                                    Save image
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingItemId(null)
                                      setEditDraft('')
                                    }}
                                    className="min-h-10 border border-white/25 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:border-white"
                                  >
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleStartEdit(item)}
                                  className="min-h-10 border border-white/20 bg-white/[0.02] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-neutral-200 hover:border-[#FFBA2E] hover:text-[#FFBA2E]"
                                >
                                  Edit image
                                </button>
                              )}
                            </div>
                          </article>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* ═══════════════════════ HOW IT WORKS ═══════════════════════ */}
          <section className="border-t border-white/12 pt-12 space-y-8">
            <div className="max-w-2xl">
              <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#FFBA2E]">
                The Method
              </p>
              <h2 className="mt-2 font-bebas text-4xl uppercase text-white">
                How the method of loci works
              </h2>
              <p className="mt-2 text-sm text-neutral-400">
                Spatial memory is often sturdier than raw list memorisation. Linking a fact to a
                physical place you already know gives your brain a fixed path to walk back down.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {METHOD_STEPS.map((step) => (
                <div key={step.num} className="border border-white/12 bg-white/[0.02] p-5 space-y-2">
                  <span className="font-mono text-xs text-[#FFBA2E]">{step.num}</span>
                  <h3 className="font-bebas text-xl uppercase text-white">{step.title}</h3>
                  <p className="text-xs text-neutral-400 leading-relaxed">{step.body}</p>
                </div>
              ))}
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              {REVIEW_RULES.map((rule) => (
                <div key={rule.label} className="border border-white/12 bg-white/[0.02] p-5 space-y-1.5">
                  <p className="text-xs font-mono uppercase tracking-wider text-neutral-400">
                    {rule.label}
                  </p>
                  <p className="text-sm font-semibold text-[#FFBA2E]">{rule.value}</p>
                  <p className="text-xs text-neutral-400 leading-relaxed">{rule.detail}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </StandaloneToolShell>
  )
}
