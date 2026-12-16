'use client'

import { useEffect, useMemo, useState } from 'react'
import { StandaloneToolShell } from '@/components/StandaloneToolShell'
import {
  COOLDOWN_SECONDS,
  DEFAULT_THRESHOLD_BPM,
  MAX_HR_BPM,
  MAX_THRESHOLD_BPM,
  MIN_HR_BPM,
  MIN_THRESHOLD_BPM,
  authorizeTransaction,
  formatCountdown,
  getBreathingPhase,
  summarizeSimulationLog,
  type SimulationDecision,
} from '@/lib/frictionWallet'

const PROCESS_STEPS = [
  {
    num: '01',
    title: 'Connect your wearable',
    body: 'A brief onboarding grants access to heart-rate data via HealthKit or Google Fit — no extra hardware needed.',
  },
  {
    num: '02',
    title: 'Continuous stress monitoring',
    body: 'The concept monitors physiological stress markers in the background around a payment attempt.',
  },
  {
    num: '03',
    title: 'The middleware checks in',
    body: 'When a transaction starts, the middleware checks the latest heart-rate reading against your personal threshold (default 110 bpm).',
  },
  {
    num: '04',
    title: 'Pause & breathe',
    body: 'If your heart rate is above the threshold, the payment pauses for a 60-second guided 4s inhale / 6s exhale breathing reset.',
  },
  {
    num: '05',
    title: 'Confirm, mindfully',
    body: 'After the cooldown ends, you decide whether to complete or skip the purchase — turning impulse into intention.',
  },
] as const

const RESULT_CARDS = [
  {
    tag: 'Feedback',
    title: 'Real-time awareness',
    body: 'Notice the link between elevated stress markers and checkout moments as they happen.',
  },
  {
    tag: 'Pause',
    title: 'Intercepted purchases',
    body: 'A log of moments when stress-induced purchases were paused so you could check in first.',
  },
  {
    tag: 'Tuning',
    title: 'Personalised thresholds',
    body: 'Adjust your bpm threshold to fit your own baseline rather than a one-size-fits-all rule.',
  },
  {
    tag: 'Habits',
    title: 'Actionable reflection',
    body: 'Practical cues for recognising emotional buying patterns without removing your autonomy.',
  },
] as const

const AUDIENCE_CARDS = [
  {
    title: 'Impulse spenders',
    body: 'People prone to fast, stress-driven purchases who want a brief pause before money leaves the account.',
  },
  {
    title: 'Financial wellness seekers',
    body: 'Anyone looking for practical friction tools to support calmer budgeting and spending habits.',
  },
  {
    title: 'Wearable users',
    body: 'People who already track heart-rate data and want to experiment with linking it to spending check-ins.',
  },
  {
    title: 'Wellness programmes',
    body: 'Teams exploring humane, autonomy-preserving approaches to stress and financial wellbeing.',
  },
] as const

const USAGE_STEPS = [
  'Set your personal heart-rate threshold (default is 110 bpm).',
  'Enter a sample purchase amount and merchant in the simulator below.',
  'Move the simulated heart-rate slider to test calm vs elevated states.',
  'When the slider crosses your threshold, start the 60-second breathing cooldown.',
  'Follow the 4-second inhale / 6-second exhale pacer until the unlock timer finishes.',
  'Choose whether to skip or complete the simulated purchase and review your session log.',
] as const

const CUSTOMER_BENEFITS = [
  'Introduces a calm 60-second buffer between wanting something and paying for it.',
  'Preserves autonomy — you always choose whether to complete or skip after the pause.',
  'Highlights how stress and checkout speed interact without shaming spending.',
  'Designed around existing wearable ecosystems (HealthKit / Google Fit) with no extra hardware.',
  'Honest concept simulation: does not diagnose stress or block real bank cards.',
] as const

const FAQ_ITEMS = [
  {
    q: 'Does this page read my real heart rate or block real payments?',
    a: 'No. This interactive page is a browser simulation of the Friction Wallet concept. It does not connect to HealthKit, Google Fit, or your bank card, and heart rate alone is never a diagnosis or guaranteed measure of stress.',
  },
  {
    q: 'Can I change my stress threshold?',
    a: 'Yes. The default threshold is 110 bpm, and you can adjust it between 85 and 140 bpm in the simulator below to see how different baselines affect the pause gate.',
  },
  {
    q: 'What happens during the 60-second pause?',
    a: 'A guided breathing pacer runs six cycles of a 4-second inhale and 6-second exhale. Once the minute finishes, you can decide calmly whether to skip or complete the simulated purchase.',
  },
  {
    q: 'Do I need extra hardware for the planned mobile concept?',
    a: 'No. The mobile middleware blueprint is designed around heart-rate readings already available through Apple HealthKit or Google Fit.',
  },
  {
    q: 'Why keep spending safeguards optional and autonomy-first?',
    a: 'Essential purchases should never be trapped behind a biometric guess. A brief pause gives your second thought a seat at the table while leaving the final call with you.',
  },
] as const

export function FrictionWalletApp() {
  const [heartRate, setHeartRate] = useState(78)
  const [threshold, setThreshold] = useState(DEFAULT_THRESHOLD_BPM)
  const [merchant, setMerchant] = useState('Coffee & Co.')
  const [amountInput, setAmountInput] = useState('48')

  // Cooldown state (100ms tick when active for smooth pacer progress)
  const [cooldownActive, setCooldownActive] = useState(false)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [cooldownUnlocked, setCooldownUnlocked] = useState(false)

  // Session decision log
  const [decisions, setDecisions] = useState<SimulationDecision[]>([])

  // FAQ state
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0)

  const auth = useMemo(() => authorizeTransaction(heartRate, threshold), [heartRate, threshold])
  const isPaused = auth.status === 'paused'

  useEffect(() => {
    if (!cooldownActive) return
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => {
        const next = Math.min(COOLDOWN_SECONDS, Math.round((prev + 0.25) * 100) / 100)
        if (next >= COOLDOWN_SECONDS) {
          setCooldownActive(false)
          setCooldownUnlocked(true)
        }
        return next
      })
    }, 250)
    return () => window.clearInterval(timer)
  }, [cooldownActive])

  const remainingSeconds = Math.max(0, COOLDOWN_SECONDS - elapsedSeconds)
  const breathing = useMemo(() => getBreathingPhase(elapsedSeconds), [elapsedSeconds])
  const summary = useMemo(() => summarizeSimulationLog(decisions), [decisions])

  const handleHeartRateChange = (nextHr: number) => {
    setHeartRate(nextHr)
    if (nextHr <= threshold) {
      setCooldownActive(false)
      setElapsedSeconds(0)
      setCooldownUnlocked(false)
    }
  }

  const handleThresholdChange = (nextThreshold: number) => {
    setThreshold(nextThreshold)
    if (heartRate <= nextThreshold) {
      setCooldownActive(false)
      setElapsedSeconds(0)
      setCooldownUnlocked(false)
    }
  }

  const startCooldown = () => {
    setElapsedSeconds(0)
    setCooldownUnlocked(false)
    setCooldownActive(true)
  }

  const resetCooldown = () => {
    setCooldownActive(false)
    setElapsedSeconds(0)
    setCooldownUnlocked(false)
  }

  const recordDecision = (outcome: 'skipped' | 'completed') => {
    const parsedAmount = Number.parseFloat(amountInput)
    const safeAmount = Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : 0
    const entry: SimulationDecision = {
      id: `fw_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      merchant: merchant.trim() || 'Sample purchase',
      amount: safeAmount,
      heartRate,
      threshold,
      outcome,
      timestamp: new Date().toISOString(),
    }
    setDecisions((prev) => [entry, ...prev])
    resetCooldown()
  }

  const parsedAmountDisplay = (() => {
    const n = Number.parseFloat(amountInput)
    return Number.isFinite(n) && n >= 0 ? `£${n.toFixed(2)}` : '£0.00'
  })()

  return (
    <StandaloneToolShell title="The Friction Wallet" category="Wealth">
      <style>{`
        @media (prefers-reduced-motion: reduce) {
          .fw-motion {
            transition: none !important;
            animation: none !important;
          }
        }
      `}</style>

      <div className="min-h-screen bg-black text-[#F2F2F2]">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 py-12 sm:py-16 space-y-16">
          {/* ═══════════════════════ HERO ═══════════════════════ */}
          <section className="grid gap-10 lg:grid-cols-12 items-center">
            <div className="lg:col-span-7 space-y-5">
              <span className="sor7ed-pill">Spend Smart · Concept Simulation</span>
              <h1 className="font-bebas text-5xl sm:text-6xl uppercase tracking-wide text-white leading-[1.05]">
                Pause the payment.{' '}
                <span className="text-[#FFBA2E]">Breathe.</span> Then spend on purpose.
              </h1>
              <p className="text-base sm:text-lg text-neutral-300 max-w-xl">
                Checkout moves faster than your second thought. The Friction Wallet explores a
                biometric spend-lock that pauses a payment when stress markers are elevated and
                guides you through a 60-second breathing reset before you decide.
              </p>

              <div className="grid grid-cols-3 gap-4 pt-2 max-w-md">
                <div className="border border-white/12 bg-white/[0.02] p-4">
                  <p className="font-bebas text-3xl text-white">
                    {DEFAULT_THRESHOLD_BPM}
                    <span className="text-base text-[#FFBA2E] ml-1">bpm</span>
                  </p>
                  <p className="text-xs text-neutral-400 mt-1">default threshold</p>
                </div>
                <div className="border border-white/12 bg-white/[0.02] p-4">
                  <p className="font-bebas text-3xl text-white">
                    {COOLDOWN_SECONDS}
                    <span className="text-base text-[#FFBA2E] ml-1">s</span>
                  </p>
                  <p className="text-xs text-neutral-400 mt-1">breathing cooldown</p>
                </div>
                <div className="border border-white/12 bg-white/[0.02] p-4">
                  <p className="font-bebas text-3xl text-white">
                    4<span className="text-base text-[#FFBA2E]">/</span>6
                    <span className="text-base text-[#FFBA2E] ml-1">s</span>
                  </p>
                  <p className="text-xs text-neutral-400 mt-1">inhale / exhale</p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 border border-white/15 bg-white/[0.02] p-6 space-y-4">
              <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#FFBA2E]">
                Simulation Scope
              </p>
              <p className="text-sm text-neutral-300">
                This tool is an interactive browser simulation of the Friction Wallet spend-lock
                concept. It lets you test how a heart-rate threshold and 1-minute breathing pause
                feel before a purchase.
              </p>
              <ul className="space-y-2 text-xs text-neutral-400 border-t border-white/10 pt-4">
                <li>• Does not measure your live heart rate or connect to wearables.</li>
                <li>• Does not connect to your bank or block real payments.</li>
                <li>• Heart rate is not a diagnosis or guaranteed measure of stress.</li>
              </ul>
              <a
                href="#simulator"
                className="inline-flex min-h-11 items-center justify-center w-full bg-[#FFBA2E] text-black text-xs font-semibold uppercase tracking-wider hover:bg-[#ffd06b] transition-colors"
              >
                Try the stress-lock simulation ↓
              </a>
            </div>
          </section>

          {/* ═══════════════════════ INTERACTIVE SIMULATOR ═══════════════════════ */}
          <section
            id="simulator"
            aria-labelledby="simulator-heading"
            className="border-t border-white/12 pt-12 space-y-6"
          >
            <div className="max-w-2xl">
              <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#FFBA2E]">
                Interactive Simulation
              </p>
              <h2
                id="simulator-heading"
                className="mt-2 font-bebas text-4xl uppercase text-white"
              >
                Try the stress-lock gate
              </h2>
              <p className="mt-2 text-sm text-neutral-400">
                Drag the simulated heart-rate slider above your threshold to trigger the 60-second
                4s inhale / 6s exhale breathing cooldown.
              </p>
            </div>

            <div className="grid gap-6 lg:grid-cols-12 items-start">
              {/* Controls & Live Gate */}
              <div className="lg:col-span-7 border border-white/15 bg-white/[0.02] p-6 space-y-6">
                {/* Payment header */}
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
                  <div>
                    <p className="text-[11px] font-mono uppercase tracking-wider text-neutral-400">
                      Simulated NFC Payment
                    </p>
                    <p className="mt-1 text-lg font-semibold text-white">
                      {parsedAmountDisplay} · {merchant.trim() || 'Sample purchase'}
                    </p>
                  </div>
                  <span
                    aria-live="polite"
                    className={`rounded-full border px-3.5 py-1 text-xs font-mono uppercase tracking-wider ${
                      isPaused
                        ? 'border-red-500/50 bg-red-500/15 text-red-300'
                        : 'border-[#FFBA2E]/50 bg-[#FFBA2E]/15 text-[#FFBA2E]'
                    }`}
                  >
                    {isPaused ? 'Paused' : 'Authorized'}
                  </span>
                </div>

                {/* Sample purchase inputs */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="fw-merchant"
                      className="block text-xs font-mono uppercase tracking-wider text-neutral-400 mb-1"
                    >
                      Merchant
                    </label>
                    <input
                      id="fw-merchant"
                      type="text"
                      value={merchant}
                      onChange={(e) => setMerchant(e.target.value)}
                      className="w-full bg-black border border-white/15 px-3 py-2 text-sm text-white focus:border-[#FFBA2E] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="fw-amount"
                      className="block text-xs font-mono uppercase tracking-wider text-neutral-400 mb-1"
                    >
                      Amount (£)
                    </label>
                    <input
                      id="fw-amount"
                      type="number"
                      min="0"
                      step="1"
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                      className="w-full bg-black border border-white/15 px-3 py-2 text-sm text-white focus:border-[#FFBA2E] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Heart rate slider */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <label htmlFor="fw-hr-slider" className="text-neutral-300 font-medium">
                      Simulated Heart Rate
                    </label>
                    <span className="font-mono font-bold text-white">{heartRate} bpm</span>
                  </div>
                  <input
                    id="fw-hr-slider"
                    type="range"
                    min={MIN_HR_BPM}
                    max={MAX_HR_BPM}
                    value={heartRate}
                    onChange={(e) => handleHeartRateChange(Number(e.target.value))}
                    className="w-full accent-[#FFBA2E] cursor-pointer"
                  />
                  <div className="flex items-center justify-between text-xs text-neutral-500 font-mono">
                    <span>{MIN_HR_BPM} bpm (calm)</span>
                    <span>Threshold: {threshold} bpm</span>
                    <span>{MAX_HR_BPM} bpm (elevated)</span>
                  </div>
                </div>

                {/* Threshold slider */}
                <div className="space-y-2 border-t border-white/10 pt-4">
                  <div className="flex items-center justify-between text-sm">
                    <label htmlFor="fw-threshold-slider" className="text-neutral-300 font-medium">
                      Personal Pause Threshold
                    </label>
                    <span className="font-mono text-[#FFBA2E]">{threshold} bpm</span>
                  </div>
                  <input
                    id="fw-threshold-slider"
                    type="range"
                    min={MIN_THRESHOLD_BPM}
                    max={MAX_THRESHOLD_BPM}
                    value={threshold}
                    onChange={(e) => handleThresholdChange(Number(e.target.value))}
                    className="w-full accent-[#FFBA2E] cursor-pointer"
                  />
                </div>

                {/* Gate result card */}
                <div
                  role="status"
                  aria-live="polite"
                  className={`border p-5 space-y-4 ${
                    isPaused
                      ? 'border-red-500/40 bg-red-500/[0.06]'
                      : 'border-[#FFBA2E]/40 bg-[#FFBA2E]/[0.05]'
                  }`}
                >
                  <div>
                    <p className="font-semibold text-white">{auth.headline}</p>
                    <p className="text-sm text-neutral-300 mt-1">{auth.detail}</p>
                  </div>

                  {isPaused ? (
                    <div className="border-t border-white/10 pt-4 space-y-4">
                      {!cooldownActive && !cooldownUnlocked ? (
                        <div className="flex flex-wrap items-center gap-3">
                          <button
                            type="button"
                            onClick={startCooldown}
                            className="px-5 py-2.5 bg-[#FFBA2E] text-black text-xs font-semibold uppercase tracking-wider hover:bg-[#ffd06b] transition-colors"
                          >
                            Start 1-minute breathing pause
                          </button>
                          <button
                            type="button"
                            onClick={() => recordDecision('skipped')}
                            className="px-4 py-2.5 border border-white/20 text-xs font-semibold uppercase tracking-wider text-neutral-200 hover:border-white/50"
                          >
                            Skip purchase now
                          </button>
                        </div>
                      ) : null}

                      {cooldownActive ? (
                        <div className="space-y-4">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-xs font-mono uppercase tracking-wider text-[#FFBA2E]">
                                Cycle {breathing.cycleNumber} of 6 ·{' '}
                                {breathing.phase === 'inhale'
                                  ? 'Inhale (4s)'
                                  : 'Exhale slowly (6s)'}
                              </p>
                              <p className="text-sm text-neutral-300 mt-0.5">
                                {breathing.phase === 'inhale'
                                  ? 'Breathe in gently through your nose…'
                                  : 'Let your shoulders drop as you breathe out…'}
                              </p>
                            </div>
                            <span className="font-mono text-2xl font-bold text-white">
                              {formatCountdown(remainingSeconds)}
                            </span>
                          </div>

                          {/* Accessible, reduced-motion-friendly pacer bar */}
                          <div className="space-y-1.5">
                            <div className="h-3 w-full bg-white/10 overflow-hidden">
                              <div
                                className="fw-motion h-full bg-[#FFBA2E] transition-all duration-200"
                                style={{
                                  width: `${Math.round(
                                    (breathing.phase === 'inhale'
                                      ? breathing.progress
                                      : 1 - breathing.progress) * 100
                                  )}%`,
                                }}
                              />
                            </div>
                            <div className="flex justify-between text-[11px] font-mono text-neutral-500">
                              <span>
                                Overall cooldown:{' '}
                                {Math.round((elapsedSeconds / COOLDOWN_SECONDS) * 100)}%
                              </span>
                              <button
                                type="button"
                                onClick={resetCooldown}
                                className="underline text-neutral-400 hover:text-white"
                              >
                                Cancel timer
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : null}

                      {cooldownUnlocked ? (
                        <div className="space-y-3">
                          <p className="text-sm font-medium text-[#FFBA2E]">
                            Cooldown complete — your second thought has the floor.
                          </p>
                          <div className="flex flex-wrap gap-3">
                            <button
                              type="button"
                              onClick={() => recordDecision('skipped')}
                              className="px-5 py-2.5 bg-[#FFBA2E] text-black text-xs font-semibold uppercase tracking-wider hover:bg-[#ffd06b]"
                            >
                              Skip purchase (save {parsedAmountDisplay})
                            </button>
                            <button
                              type="button"
                              onClick={() => recordDecision('completed')}
                              className="px-5 py-2.5 border border-white/25 text-white text-xs font-semibold uppercase tracking-wider hover:border-white/50"
                            >
                              Complete purchase deliberately
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Session log */}
              <div className="lg:col-span-5 border border-white/15 bg-white/[0.02] p-6 space-y-5">
                <div>
                  <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#FFBA2E]">
                    Session Log
                  </p>
                  <h3 className="mt-1 font-bebas text-2xl uppercase text-white">
                    Paused purchase decisions
                  </h3>
                </div>

                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="border border-white/10 bg-black p-3">
                    <p className="font-mono text-xl font-bold text-[#FFBA2E]">
                      £{summary.savedAmount.toFixed(0)}
                    </p>
                    <p className="text-[11px] text-neutral-400 mt-0.5">Skipped</p>
                  </div>
                  <div className="border border-white/10 bg-black p-3">
                    <p className="font-mono text-xl font-bold text-white">
                      {summary.skippedCount}
                    </p>
                    <p className="text-[11px] text-neutral-400 mt-0.5">Paused & skipped</p>
                  </div>
                  <div className="border border-white/10 bg-black p-3">
                    <p className="font-mono text-xl font-bold text-white">
                      {summary.completedCount}
                    </p>
                    <p className="text-[11px] text-neutral-400 mt-0.5">Completed</p>
                  </div>
                </div>

                {decisions.length === 0 ? (
                  <p className="text-xs text-neutral-500 border-t border-white/10 pt-4">
                    Trigger a pause above {threshold} bpm and log a decision to see your simulated
                    savings here.
                  </p>
                ) : (
                  <ul className="space-y-2 border-t border-white/10 pt-4 max-h-64 overflow-y-auto">
                    {decisions.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-3 border border-white/10 bg-black px-3 py-2 text-xs"
                      >
                        <div>
                          <p className="font-medium text-white">{item.merchant}</p>
                          <p className="text-neutral-500 font-mono">
                            £{item.amount.toFixed(2)} · {item.heartRate} bpm
                          </p>
                        </div>
                        <span
                          className={`font-mono uppercase text-[10px] px-2 py-0.5 border ${
                            item.outcome === 'skipped'
                              ? 'border-[#FFBA2E]/50 text-[#FFBA2E]'
                              : 'border-white/20 text-neutral-300'
                          }`}
                        >
                          {item.outcome}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </section>

          {/* ═══════════════════════ WORKING PROCESS ═══════════════════════ */}
          <section className="border-t border-white/12 pt-12 space-y-8">
            <div className="max-w-2xl">
              <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#FFBA2E]">
                Working Process
              </p>
              <h2 className="mt-2 font-bebas text-4xl uppercase text-white">
                From heartbeat to calmer habit
              </h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {PROCESS_STEPS.map((step) => (
                <div key={step.num} className="border border-white/12 bg-white/[0.02] p-5">
                  <span className="font-mono text-xl font-bold text-[#FFBA2E]">{step.num}</span>
                  <h3 className="mt-3 text-sm font-semibold text-white">{step.title}</h3>
                  <p className="mt-2 text-xs text-neutral-400">{step.body}</p>
                </div>
              ))}
            </div>
          </section>

          {/* ═══════════════════════ RESULTS & AUDIENCE ═══════════════════════ */}
          <section className="border-t border-white/12 pt-12 space-y-12">
            <div className="space-y-6">
              <h2 className="font-bebas text-3xl sm:text-4xl uppercase text-white">
                What the pause is designed to reveal
              </h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {RESULT_CARDS.map((card) => (
                  <div key={card.title} className="border border-white/12 bg-white/[0.02] p-5">
                    <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#FFBA2E]">
                      {card.tag}
                    </span>
                    <h3 className="mt-2 text-base font-semibold text-white">{card.title}</h3>
                    <p className="mt-2 text-sm text-neutral-400">{card.body}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-6">
              <h2 className="font-bebas text-3xl sm:text-4xl uppercase text-white">
                Who it&apos;s built for
              </h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {AUDIENCE_CARDS.map((card) => (
                  <div key={card.title} className="border border-white/12 bg-white/[0.02] p-5">
                    <h3 className="text-base font-semibold text-white">{card.title}</h3>
                    <p className="mt-2 text-sm text-neutral-400">{card.body}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* ═══════════════════════ USAGE & BENEFITS ═══════════════════════ */}
          <section className="border-t border-white/12 pt-12 grid gap-10 lg:grid-cols-2">
            <div className="space-y-5">
              <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#FFBA2E]">
                How to test it
              </p>
              <h2 className="font-bebas text-3xl uppercase text-white">Six quick steps</h2>
              <ol className="space-y-3">
                {USAGE_STEPS.map((text, idx) => (
                  <li key={idx} className="flex gap-3 text-sm text-neutral-300">
                    <span className="font-mono text-xs text-[#FFBA2E] pt-0.5">
                      0{idx + 1}
                    </span>
                    <span>{text}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="space-y-5">
              <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#FFBA2E]">
                Why it helps
              </p>
              <h2 className="font-bebas text-3xl uppercase text-white">Worth the 60-second pause</h2>
              <ul className="space-y-3">
                {CUSTOMER_BENEFITS.map((benefit, idx) => (
                  <li
                    key={idx}
                    className="border border-white/12 bg-white/[0.02] px-4 py-3 text-sm text-neutral-300"
                  >
                    <span className="text-[#FFBA2E] mr-2">✓</span>
                    {benefit}
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* ═══════════════════════ LOGIC BLUEPRINT ═══════════════════════ */}
          <section className="border-t border-white/12 pt-12 grid gap-8 lg:grid-cols-12 items-center">
            <div className="lg:col-span-5 space-y-4">
              <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#FFBA2E]">
                Under the Hood
              </p>
              <h2 className="font-bebas text-3xl uppercase text-white">
                Middleware logic blueprint
              </h2>
              <p className="text-sm text-neutral-400">
                The planned mobile architecture sits between wearable health readings and digital
                payment authorisation using native platform APIs.
              </p>
              <div className="flex flex-wrap gap-2 pt-2">
                {['Swift (iOS)', 'Kotlin (Android)', 'HealthKit API', 'Google Fit API'].map(
                  (pill) => (
                    <span
                      key={pill}
                      className="border border-white/15 bg-white/[0.03] px-3 py-1 text-xs font-mono text-neutral-300"
                    >
                      {pill}
                    </span>
                  )
                )}
              </div>
            </div>

            <div className="lg:col-span-7 border border-white/15 bg-[#0a0a0d] p-5 overflow-x-auto">
              <div className="text-[11px] font-mono text-neutral-500 border-b border-white/10 pb-2 mb-3">
                logic_blueprint.py
              </div>
              <pre className="text-xs sm:text-sm font-mono text-neutral-200 leading-relaxed">
                <code>{`def authorize_transaction(request):
    current_hr = health_api.get_latest_heart_rate()
    if current_hr > ${threshold}:  # Threshold for 'Stress/Impulse' state
        trigger_cooldown_lock(duration=${COOLDOWN_SECONDS})
        return "Transaction Paused: Complete 1-minute breathing to unlock."
    return "Authorized"`}</code>
              </pre>
            </div>
          </section>

          {/* ═══════════════════════ FAQ ═══════════════════════ */}
          <section className="border-t border-white/12 pt-12 max-w-3xl space-y-6">
            <div>
              <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#FFBA2E]">FAQ</p>
              <h2 className="mt-2 font-bebas text-3xl sm:text-4xl uppercase text-white">
                Common questions
              </h2>
            </div>

            <div className="space-y-3">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaqIndex === idx
                const panelId = `fw-faq-panel-${idx}`
                return (
                  <div key={item.q} className="border border-white/15 bg-white/[0.02]">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                      className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-white hover:text-[#FFBA2E] transition-colors"
                    >
                      <span>{item.q}</span>
                      <span className="font-mono text-[#FFBA2E] shrink-0">
                        {isOpen ? '−' : '+'}
                      </span>
                    </button>
                    {isOpen ? (
                      <div
                        id={panelId}
                        className="px-5 pb-4 text-sm text-neutral-300 border-t border-white/10 pt-3"
                      >
                        {item.a}
                      </div>
                    ) : null}
                  </div>
                )
              })}
            </div>
          </section>
        </div>
      </div>
    </StandaloneToolShell>
  )
}
