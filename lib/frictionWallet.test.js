import test from 'node:test'
import assert from 'node:assert/strict'
import {
  COOLDOWN_SECONDS,
  DEFAULT_THRESHOLD_BPM,
  authorizeTransaction,
  clampHeartRate,
  clampThreshold,
  formatCountdown,
  getBreathingPhase,
  summarizeSimulationLog,
} from './frictionWallet.ts'

test('authorizeTransaction pauses strictly above threshold and authorizes at or below', () => {
  const atLimit = authorizeTransaction(DEFAULT_THRESHOLD_BPM)
  assert.equal(atLimit.status, 'authorized')
  assert.equal(atLimit.cooldownSeconds, 0)

  const aboveLimit = authorizeTransaction(DEFAULT_THRESHOLD_BPM + 1)
  assert.equal(aboveLimit.status, 'paused')
  assert.equal(aboveLimit.cooldownSeconds, COOLDOWN_SECONDS)
  assert.equal(aboveLimit.headline, 'Transaction Paused: Complete 1-minute breathing to unlock.')
})

test('authorizeTransaction respects custom threshold and clamps out-of-range inputs', () => {
  assert.equal(clampHeartRate(20), 60)
  assert.equal(clampHeartRate(300), 180)
  assert.equal(clampThreshold(50), 85)
  assert.equal(clampThreshold(200), 140)

  const custom = authorizeTransaction(98, 95)
  assert.equal(custom.status, 'paused')
  assert.equal(custom.threshold, 95)
})

test('getBreathingPhase alternates 4s inhale and 6s exhale across 10s cycles', () => {
  const start = getBreathingPhase(0)
  assert.equal(start.phase, 'inhale')
  assert.equal(start.phaseDuration, 4)
  assert.equal(start.cycleNumber, 1)

  const midExhale = getBreathingPhase(6)
  assert.equal(midExhale.phase, 'exhale')
  assert.equal(midExhale.phaseDuration, 6)
  assert.equal(midExhale.cycleNumber, 1)

  const secondCycle = getBreathingPhase(11)
  assert.equal(secondCycle.phase, 'inhale')
  assert.equal(secondCycle.cycleNumber, 2)
})

test('formatCountdown formats mm:ss cleanly', () => {
  assert.equal(formatCountdown(60), '1:00')
  assert.equal(formatCountdown(42), '0:42')
  assert.equal(formatCountdown(5), '0:05')
  assert.equal(formatCountdown(0), '0:00')
  assert.equal(formatCountdown(-3), '0:00')
})

test('summarizeSimulationLog totals skipped savings and completed decisions', () => {
  const summary = summarizeSimulationLog([
    {
      id: '1',
      merchant: 'Coffee & Co.',
      amount: 48,
      heartRate: 128,
      threshold: 110,
      outcome: 'skipped',
      timestamp: '2026-12-16T00:00:00.000Z',
    },
    {
      id: '2',
      merchant: 'Online Cart',
      amount: 32.5,
      heartRate: 120,
      threshold: 110,
      outcome: 'skipped',
      timestamp: '2026-12-16T00:05:00.000Z',
    },
    {
      id: '3',
      merchant: 'Pharmacy',
      amount: 14,
      heartRate: 115,
      threshold: 110,
      outcome: 'completed',
      timestamp: '2026-12-16T00:10:00.000Z',
    },
  ])
  assert.deepEqual(summary, {
    totalDecisions: 3,
    skippedCount: 2,
    completedCount: 1,
    savedAmount: 80.5,
  })
})
