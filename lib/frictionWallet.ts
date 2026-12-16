export const DEFAULT_THRESHOLD_BPM = 110
export const MIN_HR_BPM = 60
export const MAX_HR_BPM = 180
export const MIN_THRESHOLD_BPM = 85
export const MAX_THRESHOLD_BPM = 140
export const COOLDOWN_SECONDS = 60
export const INHALE_SECONDS = 4
export const EXHALE_SECONDS = 6
export const BREATH_CYCLE_SECONDS = INHALE_SECONDS + EXHALE_SECONDS

export type TransactionStatus = 'authorized' | 'paused'

export interface AuthorizationResult {
  status: TransactionStatus
  heartRate: number
  threshold: number
  cooldownSeconds: number
  headline: string
  detail: string
}

export interface BreathingPhase {
  phase: 'inhale' | 'exhale'
  secondsInPhase: number
  phaseDuration: number
  cycleNumber: number
  progress: number
}

export interface SimulationDecision {
  id: string
  merchant: string
  amount: number
  heartRate: number
  threshold: number
  outcome: 'skipped' | 'completed'
  timestamp: string
}

export interface SimulationSummary {
  totalDecisions: number
  skippedCount: number
  completedCount: number
  savedAmount: number
}

export function clampHeartRate(bpm: number): number {
  if (!Number.isFinite(bpm)) return 78
  return Math.max(MIN_HR_BPM, Math.min(MAX_HR_BPM, Math.round(bpm)))
}

export function clampThreshold(bpm: number): number {
  if (!Number.isFinite(bpm)) return DEFAULT_THRESHOLD_BPM
  return Math.max(MIN_THRESHOLD_BPM, Math.min(MAX_THRESHOLD_BPM, Math.round(bpm)))
}

/**
 * Core Friction Wallet spend-lock check.
 * Strictly mirrors the blueprint: `current_hr > threshold` triggers a 60s breathing pause.
 */
export function authorizeTransaction(
  heartRate: number,
  threshold: number = DEFAULT_THRESHOLD_BPM
): AuthorizationResult {
  const hr = clampHeartRate(heartRate)
  const limit = clampThreshold(threshold)

  if (hr > limit) {
    return {
      status: 'paused',
      heartRate: hr,
      threshold: limit,
      cooldownSeconds: COOLDOWN_SECONDS,
      headline: 'Transaction Paused: Complete 1-minute breathing to unlock.',
      detail: `Simulated heart rate (${hr} bpm) is above your ${limit} bpm threshold. Take a breath before you decide.`,
    }
  }

  return {
    status: 'authorized',
    heartRate: hr,
    threshold: limit,
    cooldownSeconds: 0,
    headline: 'Transaction Authorized',
    detail: `Simulated heart rate (${hr} bpm) is at or below your ${limit} bpm threshold — proceed if you still want it.`,
  }
}

/**
 * 4-second inhale / 6-second exhale breathing pacer.
 */
export function getBreathingPhase(elapsedSeconds: number): BreathingPhase {
  const safeElapsed = Math.max(0, Number.isFinite(elapsedSeconds) ? elapsedSeconds : 0)
  const cycleNumber = Math.floor(safeElapsed / BREATH_CYCLE_SECONDS) + 1
  const inCycle = safeElapsed % BREATH_CYCLE_SECONDS

  if (inCycle < INHALE_SECONDS) {
    return {
      phase: 'inhale',
      secondsInPhase: Math.floor(inCycle) + 1,
      phaseDuration: INHALE_SECONDS,
      cycleNumber,
      progress: inCycle / INHALE_SECONDS,
    }
  }

  const exhaleElapsed = inCycle - INHALE_SECONDS
  return {
    phase: 'exhale',
    secondsInPhase: Math.floor(exhaleElapsed) + 1,
    phaseDuration: EXHALE_SECONDS,
    cycleNumber,
    progress: exhaleElapsed / EXHALE_SECONDS,
  }
}

export function formatCountdown(remainingSeconds: number): string {
  const clamped = Math.max(0, Math.ceil(Number.isFinite(remainingSeconds) ? remainingSeconds : 0))
  const mins = Math.floor(clamped / 60)
  const secs = clamped % 60
  return `${mins}:${String(secs).padStart(2, '0')}`
}

export function summarizeSimulationLog(entries: SimulationDecision[]): SimulationSummary {
  let skippedCount = 0
  let completedCount = 0
  let savedAmount = 0

  for (const entry of entries) {
    const safeAmount = Number.isFinite(entry.amount) && entry.amount > 0 ? entry.amount : 0
    if (entry.outcome === 'skipped') {
      skippedCount++
      savedAmount += safeAmount
    } else {
      completedCount++
    }
  }

  return {
    totalDecisions: entries.length,
    skippedCount,
    completedCount,
    savedAmount: Math.round(savedAmount * 100) / 100,
  }
}
