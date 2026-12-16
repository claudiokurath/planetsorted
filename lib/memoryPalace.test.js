import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_INTERVAL_DAYS,
  LOCI_PER_ROOM,
  MAX_CONCEPT_LENGTH,
  MAX_SCHEDULE_INTERVAL_DAYS,
  applyItemReview,
  computeNextReviewInterval,
  createPalace,
  deriveStrength,
  getLocations,
  groupItemsByRoom,
  makeAssociation,
  parseConcepts,
  parseCustomLocations,
  parseSavedPalace,
  summarizePalace,
  validatePalaceInput,
} from './memoryPalace.ts'

test('parseConcepts splits on commas, semicolons, and newlines and deduplicates case-insensitively', () => {
  const concepts = parseConcepts('Photosynthesis, mitochondria; osmosis\nphotosynthesis\n  ATP  ;  ')
  assert.deepEqual(concepts, ['Photosynthesis', 'mitochondria', 'osmosis', 'ATP'])
})

test('deriveStrength calculates intensity score and sensory layer count', () => {
  assert.deepEqual(deriveStrength(1), { intensity: 3, layers: 1 })
  assert.deepEqual(deriveStrength(3), { intensity: 9, layers: 1 })
  assert.deepEqual(deriveStrength(4), { intensity: 12, layers: 2 })
  assert.deepEqual(deriveStrength(7), { intensity: 21, layers: 3 })
  assert.deepEqual(deriveStrength(9), { intensity: 27, layers: 4 })
  assert.deepEqual(deriveStrength(10), { intensity: 30, layers: 4 })
})

test('getLocations returns 4 loci per room or overrides with custom locations', () => {
  const builtIn = getLocations(5, '')
  assert.equal(builtIn.length, 5 * LOCI_PER_ROOM)
  assert.equal(builtIn[0].room, 'Entrance Hall')
  assert.equal(builtIn[0].name, 'Front door')

  const maxBuiltIn = getLocations(10, '')
  assert.equal(maxBuiltIn.length, 40)

  const custom = getLocations(5, 'Front gate\nHallway mirror\nKitchen kettle\n')
  assert.equal(custom.length, 3)
  assert.deepEqual(custom[1], { room: 'Your route', name: 'Hallway mirror' })
  assert.deepEqual(parseCustomLocations('  A \n\n B '), ['A', 'B'])
})

test('makeAssociation is deterministic and scales sensory layers with strength', () => {
  const low = makeAssociation('Osmosis', 'Front door', 2)
  const high = makeAssociation('Osmosis', 'Front door', 10)
  assert.equal(low, makeAssociation('Osmosis', 'Front door', 2))
  assert.ok(low.includes('Osmosis'))
  assert.ok(low.includes('front door'))
  assert.ok(!low.includes('Attach a strong feeling'))
  assert.ok(high.includes('Add a distinctive sound'))
  assert.ok(high.includes('Attach a strong feeling'))
})

test('validatePalaceInput enforces required concepts, max length, capacity, and interval bounds', () => {
  const locs = getLocations(1, '') // 4 loci
  assert.equal(
    validatePalaceInput({ concepts: [], locations: locs, baseIntervalDays: 7 }).ok,
    false
  )
  assert.equal(
    validatePalaceInput({
      concepts: ['a'.repeat(MAX_CONCEPT_LENGTH + 1)],
      locations: locs,
      baseIntervalDays: 7,
    }).ok,
    false
  )
  assert.equal(
    validatePalaceInput({
      concepts: ['1', '2', '3', '4', '5'],
      locations: locs,
      baseIntervalDays: 7,
    }).ok,
    false
  )
  assert.equal(
    validatePalaceInput({
      concepts: ['1', '2'],
      locations: locs,
      baseIntervalDays: 31,
    }).ok,
    false
  )
  assert.equal(
    validatePalaceInput({
      concepts: ['1', '2'],
      locations: locs,
      baseIntervalDays: DEFAULT_INTERVAL_DAYS,
    }).ok,
    true
  )
})

test('computeNextReviewInterval doubles on success up to 180-day cap and resets to 1 day on miss', () => {
  assert.deepEqual(computeNextReviewInterval(7, 0, true), { nextDays: 7, nextStreak: 1 })
  assert.deepEqual(computeNextReviewInterval(7, 1, true), { nextDays: 14, nextStreak: 2 })
  assert.deepEqual(computeNextReviewInterval(7, 2, true), { nextDays: 28, nextStreak: 3 })
  assert.deepEqual(computeNextReviewInterval(7, 3, true), { nextDays: 56, nextStreak: 4 })
  assert.deepEqual(computeNextReviewInterval(7, 4, true), { nextDays: 112, nextStreak: 5 })
  assert.deepEqual(computeNextReviewInterval(7, 5, true), {
    nextDays: MAX_SCHEDULE_INTERVAL_DAYS,
    nextStreak: 6,
  })
  assert.deepEqual(computeNextReviewInterval(7, 4, false), { nextDays: 1, nextStreak: 0 })
})

test('createPalace, applyItemReview, summarizePalace, and groupItemsByRoom preserve route indices', () => {
  const start = new Date('2026-12-16T10:00:00.000Z')
  const palace = createPalace({
    concepts: ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon'],
    scale: 2,
    strength: 7,
    baseIntervalDays: 7,
    immersive: false,
    customLocations: '',
    now: start,
  })

  assert.equal(palace.items.length, 5)
  assert.equal(palace.items[0].room, 'Entrance Hall')
  assert.equal(palace.items[4].room, 'Living Room')

  const { updated, nextDays } = applyItemReview(palace.items[0], 7, true, start)
  assert.equal(nextDays, 7)
  assert.equal(updated.streak, 1)
  assert.equal(updated.dueAt, '2026-12-23T10:00:00.000Z')

  palace.items[0] = updated
  const summary = summarizePalace(palace, start.getTime())
  assert.deepEqual(summary, { total: 5, dueCount: 4, masteredCount: 0 })

  const dueGroups = groupItemsByRoom(palace.items, true, start.getTime())
  assert.equal(dueGroups.length, 2)
  assert.equal(dueGroups[0].room, 'Entrance Hall')
  assert.equal(dueGroups[0].items[0].routeIndex, 2) // Alpha (index 1) was reviewed
  assert.equal(dueGroups[1].room, 'Living Room')
  assert.equal(dueGroups[1].items[0].routeIndex, 5)
})

test('parseSavedPalace round-trips valid state and rejects malformed payloads', () => {
  const palace = createPalace({
    concepts: ['Photosynthesis', 'Osmosis'],
    scale: 5,
    strength: 7,
    baseIntervalDays: 7,
    immersive: true,
    customLocations: '',
    now: new Date('2026-12-16T10:00:00.000Z'),
  })

  const restored = parseSavedPalace(JSON.stringify(palace))
  assert.deepEqual(restored, palace)

  assert.equal(parseSavedPalace(null), null)
  assert.equal(parseSavedPalace('{bad json'), null)
  assert.equal(parseSavedPalace(JSON.stringify({ ...palace, version: 1 })), null)
  assert.equal(parseSavedPalace(JSON.stringify({ ...palace, scale: 99 })), null)
  assert.equal(
    parseSavedPalace(JSON.stringify({ ...palace, items: [{ ...palace.items[0], streak: -1 }] })),
    null
  )
})
