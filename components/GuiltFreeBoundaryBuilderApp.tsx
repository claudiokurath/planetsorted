'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import Link from 'next/link'
import { StandaloneToolShell } from '@/components/StandaloneToolShell'
import {
  BOUNDARY_STORAGE_KEY,
  CHANNELS,
  CHANNEL_LABELS,
  EXAMPLES,
  INTENT_LABELS,
  NAME_MAX_LENGTH,
  REASSURANCE,
  RELATIONSHIPS,
  RELATIONSHIP_LABELS,
  SITUATION_MAX_LENGTH,
  SITUATION_MIN_LENGTH,
  TONES,
  TONE_META,
  countWords,
  generateBoundaryOffline,
  hasSafetyFlag,
  regenerateToneOffline,
  type BoundaryResult,
  type Channel,
  type ExampleScenario,
  type Relationship,
  type Tone,
} from '@/lib/boundaryBuilder'

type Screen = 'compose' | 'results' | 'library'

interface StoredLibrary {
  saved: BoundaryResult[]
}

function loadSavedBoundaries(): BoundaryResult[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(BOUNDARY_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as Partial<StoredLibrary>
    if (!Array.isArray(parsed.saved)) return []
    return parsed.saved.filter(
      (item): item is BoundaryResult =>
        typeof item === 'object' &&
        item !== null &&
        typeof item.id === 'string' &&
        typeof item.intent === 'string' &&
        typeof item.ctx?.situation === 'string' &&
        typeof item.drafts?.neutral === 'string'
    )
  } catch {
    return []
  }
}

function persistSavedBoundaries(saved: BoundaryResult[]) {
  if (typeof window === 'undefined') return
  try {
    const raw = window.localStorage.getItem(BOUNDARY_STORAGE_KEY)
    const existing = raw ? (JSON.parse(raw) as Record<string, unknown>) : {}
    window.localStorage.setItem(
      BOUNDARY_STORAGE_KEY,
      JSON.stringify({ ...existing, saved })
    )
  } catch {
    // Ignore storage quota or private-browsing errors.
  }
}

export function GuiltFreeBoundaryBuilderApp({
  accessGrant,
}: {
  accessGrant?: string
} = {}) {
  const [screen, setScreen] = useState<Screen>('compose')
  const [situation, setSituation] = useState('')
  const [relationship, setRelationship] = useState<Relationship>('friend')
  const [channel, setChannel] = useState<Channel>('text')
  const [theirName, setTheirName] = useState('')
  const [yourName, setYourName] = useState('')

  const [current, setCurrent] = useState<BoundaryResult | null>(null)
  const [saved, setSaved] = useState<BoundaryResult[]>(() =>
    loadSavedBoundaries()
  )
  const [generating, setGenerating] = useState(false)
  const [regeneratingTone, setRegeneratingTone] = useState<Tone | null>(null)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [statusMessage, setStatusMessage] = useState('')
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null)

  const situationRef = useRef<HTMLTextAreaElement | null>(null)
  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const situationId = useId()
  const counterId = useId()
  const theirNameId = useId()
  const yourNameId = useId()

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && pendingDeleteId) {
        setPendingDeleteId(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [pendingDeleteId])

  useEffect(() => {
    return () => {
      if (statusTimerRef.current) clearTimeout(statusTimerRef.current)
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
    }
  }, [])

  const announce = useCallback((message: string) => {
    setStatusMessage(message)
    if (statusTimerRef.current) clearTimeout(statusTimerRef.current)
    statusTimerRef.current = setTimeout(() => setStatusMessage(''), 3200)
  }, [])

  const runGeneration = useCallback(
    async (input: {
      situation: string
      relationship: Relationship
      channel: Channel
      theirName: string
      yourName: string
    }) => {
      const trimmed = input.situation.trim()
      if (trimmed.length < SITUATION_MIN_LENGTH) return

      setGenerating(true)
      setCopiedKey(null)
      try {
        const res = await fetch('/api/tools/boundary-builder', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            situation: trimmed,
            relationship: input.relationship,
            channel: input.channel,
            theirName: input.theirName.trim(),
            yourName: input.yourName.trim(),
            access: accessGrant,
          }),
        })
        if (res.ok) {
          const data = (await res.json()) as BoundaryResult
          if (data?.drafts?.neutral) {
            setCurrent(data)
            setScreen('results')
            window.scrollTo({ top: 0, behavior: 'smooth' })
            return
          }
        }
      } catch {
        // Fall back to deterministic local engine below.
      } finally {
        setGenerating(false)
      }

      const offline = generateBoundaryOffline(input)
      setCurrent(offline)
      setScreen('results')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    },
    [accessGrant]
  )

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    await runGeneration({
      situation,
      relationship,
      channel,
      theirName,
      yourName,
    })
  }

  const handleLoadExample = (example: ExampleScenario) => {
    setSituation(example.situation)
    setRelationship(example.relationship)
    setChannel(example.channel)
    setTheirName(example.theirName)
    situationRef.current?.focus()
  }

  const handleSeeDemo = () => {
    const demo = EXAMPLES[0]
    setSituation(demo.situation)
    setRelationship(demo.relationship)
    setChannel(demo.channel)
    setTheirName(demo.theirName)
    const result = generateBoundaryOffline({
      situation: demo.situation,
      relationship: demo.relationship,
      channel: demo.channel,
      theirName: demo.theirName,
      yourName,
    })
    setCurrent(result)
    setScreen('results')
    announce('Example boundary loaded.')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleStartNew = () => {
    setSituation('')
    setTheirName('')
    setYourName('')
    setRelationship('friend')
    setChannel('text')
    setScreen('compose')
    setTimeout(() => situationRef.current?.focus(), 80)
  }

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      announce('Copied to clipboard.')
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
      copyTimerRef.current = setTimeout(() => setCopiedKey(null), 1800)
    } catch {
      announce('Could not copy automatically. Select the text and copy it.')
    }
  }

  const handleRegenerate = async (tone: Tone) => {
    if (!current || regeneratingTone) return
    setRegeneratingTone(tone)
    try {
      const res = await fetch('/api/tools/boundary-builder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          situation: current.ctx.situation,
          relationship: current.ctx.relationship,
          channel: current.ctx.channel,
          theirName: current.ctx.theirName,
          yourName: current.ctx.yourName,
          regenerateTone: tone,
          currentDraft: current.drafts[tone],
          access: accessGrant,
        }),
      })
      if (res.ok) {
        const data = (await res.json()) as { draft?: string }
        if (typeof data.draft === 'string' && data.draft.trim()) {
          setCurrent((prev) =>
            prev
              ? {
                  ...prev,
                  drafts: { ...prev.drafts, [tone]: data.draft!.trim() },
                }
              : prev
          )
          announce(`${TONE_META[tone].label} draft updated.`)
          return
        }
      }
    } catch {
      // Fall back to deterministic offline variant below.
    } finally {
      setRegeneratingTone(null)
    }

    setCurrent((prev) =>
      prev
        ? {
            ...prev,
            drafts: {
              ...prev.drafts,
              [tone]: regenerateToneOffline(prev.drafts[tone], tone),
            },
          }
        : prev
    )
    announce(`${TONE_META[tone].label} draft updated.`)
  }

  const handleSave = () => {
    if (!current) return
    if (saved.some((item) => item.id === current.id)) {
      announce('Already in your saved library.')
      return
    }
    const next = [current, ...saved]
    setSaved(next)
    persistSavedBoundaries(next)
    announce('Saved to your browser library.')
  }

  const handleConfirmDelete = () => {
    if (!pendingDeleteId) return
    const next = saved.filter((item) => item.id !== pendingDeleteId)
    setSaved(next)
    persistSavedBoundaries(next)
    setPendingDeleteId(null)
    announce('Removed from saved library.')
  }

  const handleOpenSaved = (item: BoundaryResult) => {
    setCurrent(item)
    setSituation(item.ctx.situation)
    setRelationship(item.ctx.relationship)
    setChannel(item.ctx.channel)
    setTheirName(item.ctx.theirName)
    setYourName(item.ctx.yourName)
    setScreen('results')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const trimmedLength = situation.trim().length
  const canGenerate = trimmedLength >= SITUATION_MIN_LENGTH && !generating
  const isCurrentSaved = current
    ? saved.some((item) => item.id === current.id)
    : false
  const showSafetyNote = current ? hasSafetyFlag(current.ctx.situation) : false
  const reassurance = current
    ? REASSURANCE[current.intent] || REASSURANCE.generic_decline
    : null

  return (
    <StandaloneToolShell
      title="The Guilt-Free Boundary Builder"
      category="Connection"
    >
      <style>{`
        @keyframes gfbb-fade {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: none; }
        }
        .gfbb-fade { animation: gfbb-fade .25s ease-out both; }
        @media (prefers-reduced-motion: reduce) {
          .gfbb-fade { animation: none; }
        }
        @media print {
          .gfbb-no-print { display: none !important; }
          .gfbb-print-card {
            background: #ffffff !important;
            color: #000000 !important;
            border: 1px solid #bbbbbb !important;
            break-inside: avoid;
          }
          .gfbb-print-card pre {
            color: #000000 !important;
            background: transparent !important;
          }
        }
      `}</style>

      <div className="min-h-screen bg-black text-white">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 pb-16">
          {/* Sub-navigation bar */}
          <div className="gfbb-no-print flex flex-wrap items-center justify-between gap-3 border-b border-[#2A2A2A] py-4">
            <div
              className="flex flex-wrap items-center gap-2"
              role="tablist"
              aria-label="Boundary builder views"
            >
              <button
                type="button"
                role="tab"
                aria-selected={screen === 'compose'}
                onClick={() => setScreen('compose')}
                className={`min-h-11 px-4 py-2 text-sm font-medium transition border ${
                  screen === 'compose'
                    ? 'border-[#FFBA2E] bg-[#FFBA2E] text-black'
                    : 'border-[#2A2A2A] bg-[#141414] text-white hover:border-[#FFBA2E]'
                }`}
              >
                Write a boundary
              </button>
              {current && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={screen === 'results'}
                  onClick={() => setScreen('results')}
                  className={`min-h-11 px-4 py-2 text-sm font-medium transition border ${
                    screen === 'results'
                      ? 'border-[#FFBA2E] bg-[#FFBA2E] text-black'
                      : 'border-[#2A2A2A] bg-[#141414] text-white hover:border-[#FFBA2E]'
                  }`}
                >
                  Current drafts
                </button>
              )}
              <button
                type="button"
                role="tab"
                aria-selected={screen === 'library'}
                onClick={() => setScreen('library')}
                className={`min-h-11 px-4 py-2 text-sm font-medium transition border ${
                  screen === 'library'
                    ? 'border-[#FFBA2E] bg-[#FFBA2E] text-black'
                    : 'border-[#2A2A2A] bg-[#141414] text-white hover:border-[#FFBA2E]'
                }`}
              >
                Saved (<span suppressHydrationWarning>{saved.length}</span>)
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSeeDemo}
                className="min-h-11 border border-[#2A2A2A] bg-[#141414] px-4 py-2 text-sm font-medium text-[#BDBDBD] transition hover:border-[#FFBA2E] hover:text-white"
              >
                See an example
              </button>
            </div>
          </div>

          {/* Live status announcements */}
          <div
            role="status"
            aria-live="polite"
            className="gfbb-no-print min-h-[28px] pt-3"
          >
            {statusMessage && (
              <p className="text-sm font-medium text-[#FFBA2E]">
                {statusMessage}
              </p>
            )}
          </div>

          {/* SCREEN 1: COMPOSE */}
          {screen === 'compose' && (
            <div className="space-y-10 pt-4">
              {/* Hero */}
              <header className="space-y-5 border-b border-[#2A2A2A] pb-10">
                <p className="text-xs font-medium uppercase tracking-[0.18em] text-[#FFBA2E]">
                  Say no without the three-paragraph apology
                </p>
                <h1 className="max-w-3xl text-4xl sm:text-5xl lg:text-6xl leading-[1.05] text-white">
                  The message you&apos;ve been drafting for two days.{' '}
                  <span className="text-[#FFBA2E]">
                    Written for you in ten seconds.
                  </span>
                </h1>
                <p className="max-w-2xl text-base text-[#BDBDBD]">
                  Type the situation as messily as it sits in your head. Get
                  softer, neutral and firmer drafts, a no-explanation option,
                  and ready replies to likely pushback.
                </p>

                {/* Promise strip */}
                <div className="grid gap-4 pt-3 sm:grid-cols-3">
                  <div className="border border-[#2A2A2A] bg-[#141414] p-5">
                    <h2 className="text-lg text-white">No guilt spirals</h2>
                    <p className="mt-2 text-sm text-[#BDBDBD]">
                      Clear wording that names your limit without negotiating it
                      away.
                    </p>
                  </div>
                  <div className="border border-[#2A2A2A] bg-[#141414] p-5">
                    <h2 className="text-lg text-white">No over-explaining</h2>
                    <p className="mt-2 text-sm text-[#BDBDBD]">
                      Your no does not need seven footnotes or a defence brief.
                    </p>
                  </div>
                  <div className="border border-[#2A2A2A] bg-[#141414] p-5">
                    <h2 className="text-lg text-white">No hours of drafting</h2>
                    <p className="mt-2 text-sm text-[#BDBDBD]">
                      Three tones and pushback replies ready to copy straight
                      into your message.
                    </p>
                  </div>
                </div>
              </header>

              {/* Composer form */}
              <form
                onSubmit={handleSubmit}
                className="space-y-8 border border-[#2A2A2A] bg-[#141414] p-6 sm:p-8"
              >
                <div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
                    <label
                      htmlFor={situationId}
                      className="text-base font-medium text-white"
                    >
                      What&apos;s the situation?
                    </label>
                    <span
                      id={counterId}
                      className="text-sm text-[#BDBDBD]"
                    >
                      {trimmedLength} / {SITUATION_MAX_LENGTH} characters
                      {trimmedLength > 0 && trimmedLength < SITUATION_MIN_LENGTH
                        ? ` (write at least ${SITUATION_MIN_LENGTH})`
                        : ''}
                    </span>
                  </div>
                  <textarea
                    ref={situationRef}
                    id={situationId}
                    aria-describedby={counterId}
                    rows={5}
                    maxLength={SITUATION_MAX_LENGTH}
                    value={situation}
                    onChange={(event) => setSituation(event.target.value)}
                    placeholder="e.g. My sister invited me to her hen do in Portugal in September. Flights and hotel are £800 minimum. I can't afford it and I've been putting off replying for a week."
                    className="w-full min-h-[160px] resize-y border border-[#2A2A2A] bg-black p-4 text-base text-white placeholder-[#BDBDBD]/60 outline-none focus:border-[#FFBA2E]"
                  />
                </div>

                {/* Example scenario chips */}
                <div>
                  <p className="mb-3 text-sm font-medium text-[#BDBDBD]">
                    Or start with a common scenario:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {EXAMPLES.map((example) => (
                      <button
                        key={example.key}
                        type="button"
                        onClick={() => handleLoadExample(example)}
                        className="min-h-10 border border-[#2A2A2A] bg-black px-3.5 py-2 text-sm text-[#BDBDBD] transition hover:border-[#FFBA2E] hover:text-white"
                      >
                        {example.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Segmented pickers */}
                <div className="grid gap-6 md:grid-cols-2">
                  <div>
                    <p
                      id="gfbb-rel-label"
                      className="mb-3 text-sm font-medium text-white"
                    >
                      Who is this for?
                    </p>
                    <div
                      role="radiogroup"
                      aria-labelledby="gfbb-rel-label"
                      className="flex flex-wrap gap-2"
                    >
                      {RELATIONSHIPS.map((rel) => {
                        const active = relationship === rel
                        return (
                          <button
                            key={rel}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => setRelationship(rel)}
                            className={`min-h-11 px-3.5 py-2 text-sm font-medium border transition ${
                              active
                                ? 'border-[#FFBA2E] bg-[#FFBA2E] text-black'
                                : 'border-[#2A2A2A] bg-black text-white hover:border-[#FFBA2E]'
                            }`}
                          >
                            {RELATIONSHIP_LABELS[rel]}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div>
                    <p
                      id="gfbb-channel-label"
                      className="mb-3 text-sm font-medium text-white"
                    >
                      How are you sending it?
                    </p>
                    <div
                      role="radiogroup"
                      aria-labelledby="gfbb-channel-label"
                      className="flex flex-wrap gap-2"
                    >
                      {CHANNELS.map((ch) => {
                        const active = channel === ch
                        return (
                          <button
                            key={ch}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => setChannel(ch)}
                            className={`min-h-11 px-4 py-2 text-sm font-medium border transition ${
                              active
                                ? 'border-[#FFBA2E] bg-[#FFBA2E] text-black'
                                : 'border-[#2A2A2A] bg-black text-white hover:border-[#FFBA2E]'
                            }`}
                          >
                            {CHANNEL_LABELS[ch]}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </div>

                {/* Optional names */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor={theirNameId}
                      className="mb-2 block text-sm font-medium text-[#BDBDBD]"
                    >
                      Their name (optional)
                    </label>
                    <input
                      id={theirNameId}
                      type="text"
                      maxLength={NAME_MAX_LENGTH}
                      value={theirName}
                      onChange={(event) => setTheirName(event.target.value)}
                      placeholder="e.g. Meg"
                      className="w-full border border-[#2A2A2A] bg-black px-4 py-3 text-base text-white placeholder-[#BDBDBD]/60 outline-none focus:border-[#FFBA2E]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={yourNameId}
                      className="mb-2 block text-sm font-medium text-[#BDBDBD]"
                    >
                      Your name (optional)
                    </label>
                    <input
                      id={yourNameId}
                      type="text"
                      maxLength={NAME_MAX_LENGTH}
                      value={yourName}
                      onChange={(event) => setYourName(event.target.value)}
                      placeholder="e.g. Sam"
                      className="w-full border border-[#2A2A2A] bg-black px-4 py-3 text-base text-white placeholder-[#BDBDBD]/60 outline-none focus:border-[#FFBA2E]"
                    />
                  </div>
                </div>

                {/* Submit */}
                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#2A2A2A] pt-6">
                  <button
                    type="submit"
                    data-tool-primary
                    disabled={!canGenerate}
                    className="min-h-13 bg-[#FFBA2E] px-8 py-3.5 text-base font-medium text-black transition hover:opacity-90 disabled:opacity-40"
                  >
                    {generating ? 'Writing drafts…' : 'Write my drafts'}
                  </button>
                  <p className="text-sm text-[#BDBDBD]">
                    Nothing is sent automatically. Copy only what feels right.
                  </p>
                </div>
              </form>
            </div>
          )}

          {/* SCREEN 2: RESULTS */}
          {screen === 'results' && current && (
            <div className="space-y-8 pt-4">
              {/* Action bar */}
              <div className="gfbb-no-print flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-3xl sm:text-4xl text-white">
                  Your boundary drafts
                </h1>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleStartNew}
                    className="min-h-11 border border-[#2A2A2A] bg-[#141414] px-4 py-2 text-sm font-medium text-white transition hover:border-[#FFBA2E]"
                  >
                    Write a new boundary
                  </button>
                  <button
                    type="button"
                    onClick={handleSave}
                    className="min-h-11 border border-[#FFBA2E] bg-[#FFBA2E] px-4 py-2 text-sm font-medium text-black transition hover:opacity-90"
                  >
                    {isCurrentSaved ? 'Saved in library' : 'Save to library'}
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="min-h-11 border border-[#2A2A2A] bg-[#141414] px-4 py-2 text-sm font-medium text-white transition hover:border-[#FFBA2E]"
                  >
                    Print drafts
                  </button>
                </div>
              </div>

              {/* Optional safety note for high-risk situations */}
              {showSafetyNote && (
                <aside
                  role="note"
                  className="gfbb-print-card border border-[#FFBA2E] bg-[#141414] p-5"
                >
                  <p className="text-sm font-medium uppercase tracking-wider text-[#FFBA2E]">
                    Safety note
                  </p>
                  <p className="mt-2 text-base text-white">
                    If you feel unsafe or are dealing with abuse or thoughts of
                    self-harm, a message template is not enough. In the UK you
                    can call Samaritans on 116 123, the National Domestic Abuse
                    Helpline on 0808 2000 247, or 999 in an emergency.
                  </p>
                </aside>
              )}

              {/* Reassurance card */}
              {reassurance && (
                <div className="gfbb-fade gfbb-print-card border border-[#2A2A2A] border-l-4 border-l-[#FFBA2E] bg-[#141414] p-6">
                  <p className="text-base sm:text-lg text-[#BDBDBD]">
                    {reassurance.lead}
                    <strong className="font-bold text-white">
                      {reassurance.emphasis}
                    </strong>
                  </p>
                </div>
              )}

              {/* Situation echo */}
              <section className="gfbb-print-card border border-[#2A2A2A] bg-[#141414] p-6 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium uppercase tracking-wider text-[#BDBDBD]">
                    The situation
                  </span>
                  <span className="text-sm font-medium text-[#FFBA2E]">
                    {INTENT_LABELS[current.intent]}
                  </span>
                </div>
                <p className="text-base text-white">{current.ctx.situation}</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <span className="border border-[#2A2A2A] bg-black px-3 py-1 text-sm text-[#BDBDBD]">
                    {RELATIONSHIP_LABELS[current.ctx.relationship]}
                  </span>
                  <span className="border border-[#2A2A2A] bg-black px-3 py-1 text-sm text-[#BDBDBD]">
                    {CHANNEL_LABELS[current.ctx.channel]}
                  </span>
                  {current.ctx.theirName && (
                    <span className="border border-[#2A2A2A] bg-black px-3 py-1 text-sm text-[#BDBDBD]">
                      To: {current.ctx.theirName}
                    </span>
                  )}
                </div>
              </section>

              {/* Three tones grid */}
              <section className="space-y-4">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-2xl sm:text-3xl text-white">
                    Three tones
                  </h2>
                  <span className="text-sm text-[#BDBDBD]">Pick one</span>
                </div>
                <div className="grid gap-5 md:grid-cols-3">
                  {TONES.map((tone) => {
                    const body = current.drafts[tone]
                    const words = countWords(body)
                    const copyId = `tone-${tone}`
                    const isCopied = copiedKey === copyId
                    const isRegenerating = regeneratingTone === tone
                    const isNeutral = tone === 'neutral'
                    return (
                      <article
                        key={tone}
                        className={`gfbb-print-card flex flex-col justify-between border bg-[#141414] p-6 ${
                          isNeutral
                            ? 'border-[#2A2A2A] border-t-3 border-t-[#FFBA2E]'
                            : 'border-[#2A2A2A] border-t-3 border-t-white/40'
                        }`}
                      >
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`px-3 py-1 text-xs font-medium uppercase tracking-wider ${
                                isNeutral
                                  ? 'bg-[#FFBA2E] text-black'
                                  : 'border border-[#2A2A2A] bg-black text-white'
                              }`}
                            >
                              {TONE_META[tone].label}
                            </span>
                            <span className="text-sm text-[#BDBDBD]">
                              {words} {words === 1 ? 'word' : 'words'}
                            </span>
                          </div>
                          <p className="text-sm text-[#BDBDBD]">
                            {TONE_META[tone].description}
                          </p>
                          <pre className="whitespace-pre-wrap break-words border border-[#2A2A2A] bg-black p-4 font-sans text-base leading-relaxed text-white">
                            {body}
                          </pre>
                        </div>

                        <div className="gfbb-no-print mt-5 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => handleCopy(copyId, body)}
                            className="flex-1 min-h-11 bg-[#FFBA2E] px-4 py-2.5 text-sm font-medium text-black transition hover:opacity-90"
                          >
                            {isCopied ? 'Copied' : 'Copy draft'}
                          </button>
                          <button
                            type="button"
                            disabled={regeneratingTone !== null}
                            onClick={() => handleRegenerate(tone)}
                            className="min-h-11 border border-[#2A2A2A] bg-black px-4 py-2.5 text-sm font-medium text-white transition hover:border-[#FFBA2E] disabled:opacity-40"
                          >
                            {isRegenerating ? 'Updating…' : 'Regenerate'}
                          </button>
                        </div>
                      </article>
                    )
                  })}
                </div>
              </section>

              {/* No explanation version */}
              <section className="space-y-4">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-2xl sm:text-3xl text-white">
                    No-explanation version
                  </h2>
                  <span className="text-sm text-[#BDBDBD]">
                    For when you&apos;re done
                  </span>
                </div>
                <article className="gfbb-print-card border border-[#2A2A2A] border-t-3 border-t-[#FFBA2E] bg-[#141414] p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="border border-[#FFBA2E] px-3 py-1 text-xs font-medium uppercase tracking-wider text-[#FFBA2E]">
                      No explanation
                    </span>
                    <span className="text-sm text-[#BDBDBD]">
                      {countWords(current.drafts.noExplain)} words
                    </span>
                  </div>
                  <p className="text-sm text-[#BDBDBD]">
                    &ldquo;No&rdquo; is a full sentence. This is it.
                  </p>
                  <pre className="whitespace-pre-wrap break-words border border-[#2A2A2A] bg-black p-4 font-sans text-base leading-relaxed text-white">
                    {current.drafts.noExplain}
                  </pre>
                  <div className="gfbb-no-print">
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy('no-explain', current.drafts.noExplain)
                      }
                      className="min-h-11 bg-[#FFBA2E] px-5 py-2.5 text-sm font-medium text-black transition hover:opacity-90"
                    >
                      {copiedKey === 'no-explain' ? 'Copied' : 'Copy draft'}
                    </button>
                  </div>
                </article>
              </section>

              {/* Anticipated pushback */}
              <section className="space-y-4">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-2xl sm:text-3xl text-white">
                    What they might say back
                  </h2>
                  <span className="text-sm text-[#BDBDBD]">Ready replies</span>
                </div>
                <div className="space-y-4">
                  {current.pushback.map((item, idx) => {
                    const copyId = `pushback-${idx}`
                    return (
                      <article
                        key={idx}
                        className="gfbb-print-card border border-[#2A2A2A] bg-[#141414] p-6 space-y-3"
                      >
                        <p className="text-base text-[#BDBDBD]">
                          &ldquo;{item.q}&rdquo;
                        </p>
                        <p className="text-base text-white">
                          <strong className="font-bold text-[#FFBA2E]">
                            You:{' '}
                          </strong>
                          {item.a}
                        </p>
                        <div className="gfbb-no-print pt-1">
                          <button
                            type="button"
                            onClick={() => handleCopy(copyId, item.a)}
                            className="min-h-10 border border-[#2A2A2A] bg-black px-4 py-2 text-sm font-medium text-white transition hover:border-[#FFBA2E]"
                          >
                            {copiedKey === copyId ? 'Copied' : 'Copy reply'}
                          </button>
                        </div>
                      </article>
                    )
                  })}
                </div>
              </section>
            </div>
          )}

          {/* SCREEN 3: SAVED LIBRARY */}
          {screen === 'library' && (
            <div className="space-y-6 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-3xl sm:text-4xl text-white">
                    Saved boundaries
                  </h1>
                  <p className="mt-1 text-base text-[#BDBDBD]">
                    Stored in this browser so recurring requests take two taps.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleStartNew}
                  className="min-h-11 bg-[#FFBA2E] px-5 py-2.5 text-sm font-medium text-black transition hover:opacity-90"
                >
                  Write a new boundary
                </button>
              </div>

              {saved.length === 0 ? (
                <div className="border border-[#2A2A2A] bg-[#141414] p-8 space-y-4">
                  <h2 className="text-2xl text-white">
                    No saved boundaries yet
                  </h2>
                  <p className="max-w-xl text-base text-[#BDBDBD]">
                    Save a draft after generating it and it will appear here —
                    useful when the same request comes back around.
                  </p>
                  <button
                    type="button"
                    onClick={handleStartNew}
                    className="min-h-11 bg-[#FFBA2E] px-5 py-2.5 text-sm font-medium text-black transition hover:opacity-90"
                  >
                    Write your first boundary
                  </button>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {saved.map((item) => {
                    const preview =
                      item.ctx.situation.length > 110
                        ? `${item.ctx.situation.slice(0, 110)}…`
                        : item.ctx.situation
                    const date = new Date(item.createdAt).toLocaleDateString(
                      'en-GB',
                      { day: '2-digit', month: 'short' }
                    )
                    return (
                      <article
                        key={item.id}
                        className="flex flex-col justify-between border border-[#2A2A2A] bg-[#141414] p-6 space-y-4"
                      >
                        <div className="space-y-2">
                          <p className="text-sm font-medium text-[#FFBA2E]">
                            {INTENT_LABELS[item.intent]} ·{' '}
                            {RELATIONSHIP_LABELS[item.ctx.relationship]}
                          </p>
                          <p className="text-base text-white">{preview}</p>
                          <p className="text-sm text-[#BDBDBD]">
                            {CHANNEL_LABELS[item.ctx.channel]}
                            {item.ctx.theirName
                              ? ` · To ${item.ctx.theirName}`
                              : ''}{' '}
                            · Saved {date}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 pt-2">
                          <button
                            type="button"
                            onClick={() => handleOpenSaved(item)}
                            className="min-h-11 flex-1 bg-[#FFBA2E] px-4 py-2 text-sm font-medium text-black transition hover:opacity-90"
                          >
                            Open drafts
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDeleteId(item.id)}
                            className="min-h-11 border border-[#2A2A2A] bg-black px-4 py-2 text-sm font-medium text-[#BDBDBD] transition hover:border-[#FFBA2E] hover:text-white"
                          >
                            Remove
                          </button>
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* Disclaimer + Footer */}
          <footer className="gfbb-no-print mt-14 space-y-4 border-t border-[#2A2A2A] pt-8">
            <p className="max-w-2xl text-sm text-[#BDBDBD]">
              The Guilt-Free Boundary Builder helps you find the words. It does
              not replace therapy or professional advice for high-risk
              situations.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-sm text-[#BDBDBD]">
              <p>© 2026 Planet Sorted · SOR7ED LIMITED</p>
              <Link
                href="/tools"
                target="_top"
                className="text-white transition hover:text-[#FFBA2E]"
              >
                Back to Toolbox
              </Link>
            </div>
          </footer>
        </div>
      </div>

      {/* Delete confirmation modal */}
      {pendingDeleteId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gfbb-delete-title"
          className="gfbb-no-print fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) setPendingDeleteId(null)
          }}
        >
          <div className="w-full max-w-md border border-[#2A2A2A] bg-[#141414] p-6 space-y-4">
            <h2 id="gfbb-delete-title" className="text-2xl text-white">
              Remove saved boundary?
            </h2>
            <p className="text-base text-[#BDBDBD]">
              This removes the saved draft from this browser. You can always
              write a fresh one later.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPendingDeleteId(null)}
                className="min-h-11 border border-[#2A2A2A] bg-black px-4 py-2 text-sm font-medium text-white transition hover:border-[#FFBA2E]"
              >
                Keep it
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="min-h-11 bg-[#FFBA2E] px-5 py-2 text-sm font-medium text-black transition hover:opacity-90"
              >
                Remove draft
              </button>
            </div>
          </div>
        </div>
      )}
    </StandaloneToolShell>
  )
}
