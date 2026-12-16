export const STORAGE_KEY = 'memory-palace-builder-v2'
export const LOCI_PER_ROOM = 4
export const MIN_SCALE = 1
export const MAX_SCALE = 10
export const DEFAULT_SCALE = 5
export const MIN_STRENGTH = 1
export const MAX_STRENGTH = 10
export const DEFAULT_STRENGTH = 7
export const MIN_INTERVAL_DAYS = 1
export const MAX_INTERVAL_DAYS = 30
export const DEFAULT_INTERVAL_DAYS = 7
export const MAX_SCHEDULE_INTERVAL_DAYS = 180
export const MAX_CONCEPT_LENGTH = 250
export const MAX_ASSOCIATION_LENGTH = 600
export const MASTERED_STREAK = 3
export const MAX_SAVED_ITEMS = 200

export interface PalaceRoom {
  readonly name: string
  readonly loci: readonly string[]
}

export const ROOMS: readonly PalaceRoom[] = [
  { name: 'Entrance Hall', loci: ['Front door', 'Doormat', 'Coat hooks', 'Hall mirror'] },
  { name: 'Living Room', loci: ['Sofa', 'Coffee table', 'Fireplace', 'Bookshelf'] },
  { name: 'Kitchen', loci: ['Sink', 'Refrigerator', 'Stove', 'Pantry'] },
  { name: 'Dining Room', loci: ['Dining table', 'Chandelier', 'Sideboard', 'Window'] },
  { name: 'Staircase', loci: ['Bottom step', 'Banister', 'Landing window', 'Top step'] },
  { name: 'Bedroom', loci: ['Bed', 'Wardrobe', 'Bedside lamp', 'Dresser'] },
  { name: 'Bathroom', loci: ['Bathtub', 'Wash basin', 'Towel rail', 'Medicine cabinet'] },
  { name: 'Study', loci: ['Desk', 'Chair', 'Globe', 'Filing cabinet'] },
  { name: 'Garden', loci: ['Garden gate', 'Fountain', 'Bench', 'Flower bed'] },
  { name: 'Garage', loci: ['Garage door', 'Workbench', 'Car', 'Tool wall'] },
] as const

export const EXAMPLE_CONCEPTS = [
  'Photosynthesis',
  'Mitochondria',
  'Osmosis',
  'ATP Synthase',
  'Active Transport',
  'Cell Membrane',
] as const

export interface PalaceLocation {
  room: string
  name: string
}

export interface PalaceItem {
  id: string
  concept: string
  room: string
  location: string
  association: string
  streak: number
  dueAt: string
  lastReviewedAt: string | null
}

export interface MemoryPalace {
  version: 2
  createdAt: string
  scale: number
  strength: number
  baseIntervalDays: number
  immersive: boolean
  customLocations: string
  items: PalaceItem[]
}

export interface DerivedStrength {
  intensity: number
  layers: 1 | 2 | 3 | 4
}

export interface PalaceValidationResult {
  ok: boolean
  error: string | null
}

export interface PalaceSummary {
  total: number
  dueCount: number
  masteredCount: number
}

export interface IndexedPalaceItem {
  item: PalaceItem
  routeIndex: number
}

export interface RoomGroup {
  room: string
  items: IndexedPalaceItem[]
}

export function clampScale(scale: number): number {
  if (!Number.isFinite(scale)) return DEFAULT_SCALE
  return Math.max(MIN_SCALE, Math.min(MAX_SCALE, Math.round(scale)))
}

export function clampStrength(strength: number): number {
  if (!Number.isFinite(strength)) return DEFAULT_STRENGTH
  return Math.max(MIN_STRENGTH, Math.min(MAX_STRENGTH, Math.round(strength)))
}

/**
 * Splits concepts on commas, semicolons, or newlines and deduplicates
 * case-insensitively while preserving the first occurrence's casing.
 */
export function parseConcepts(text: string): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const raw of text.split(/[,;\n]+/)) {
    const trimmed = raw.trim()
    if (!trimmed) continue
    const key = trimmed.toLocaleLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(trimmed)
  }
  return result
}

export function parseCustomLocations(text: string): string[] {
  return text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
}

export function deriveStrength(strength: number): DerivedStrength {
  const s = clampStrength(strength)
  const layers: 1 | 2 | 3 | 4 = s >= 9 ? 4 : s >= 7 ? 3 : s >= 4 ? 2 : 1
  return {
    intensity: s * 3,
    layers,
  }
}

export function getLocations(scale: number, customText: string): PalaceLocation[] {
  const custom = parseCustomLocations(customText)
  if (custom.length > 0) {
    return custom.map((name) => ({ room: 'Your route', name }))
  }
  const safeScale = clampScale(scale)
  return ROOMS.slice(0, safeScale).flatMap((room) =>
    room.loci.map((name) => ({ room: room.name, name }))
  )
}

export function hashText(text: string): number {
  let h = 0
  for (const ch of text) {
    h = (h * 31 + (ch.codePointAt(0) ?? 0)) >>> 0
  }
  return h
}

/**
 * Deterministic template-based scene generator (no AI model).
 */
export function makeAssociation(concept: string, location: string, strength: number): string {
  const { layers } = deriveStrength(strength)
  const spot = location.toLowerCase()
  const scenes = [
    `A gigantic, glowing version of “${concept}” is wedged into the ${spot}.`,
    `A tiny, very serious performer is acting out “${concept}” on top of the ${spot}.`,
    `A noisy machine labelled “${concept}” bursts out of the ${spot}.`,
    `The ${spot} turns into a living character that proudly represents “${concept}”.`,
  ]
  const parts = [scenes[hashText(concept) % scenes.length]]
  if (layers >= 2) {
    parts.push('It moves in an exaggerated, surprising way and interacts with the location.')
  }
  if (layers >= 3) {
    parts.push('Add a distinctive sound and a texture you can almost feel.')
  }
  if (layers >= 4) {
    parts.push('Attach a strong feeling, such as delight, disgust or awe.')
  }
  parts.push('Replace the label with a concrete picture of what the concept actually means.')
  return parts.join(' ')
}

export function validatePalaceInput(input: {
  concepts: string[]
  locations: PalaceLocation[]
  baseIntervalDays: number
}): PalaceValidationResult {
  const { concepts, locations, baseIntervalDays } = input
  if (concepts.length === 0) {
    return { ok: false, error: 'Enter at least one concept.' }
  }
  if (concepts.some((c) => c.length > MAX_CONCEPT_LENGTH)) {
    return {
      ok: false,
      error: `Each concept must be ${MAX_CONCEPT_LENGTH} characters or fewer.`,
    }
  }
  if (concepts.length > locations.length) {
    return {
      ok: false,
      error: `This palace has ${locations.length} locations but you entered ${concepts.length} concepts. Raise the scale, add locations or shorten the list.`,
    }
  }
  if (
    !Number.isInteger(baseIntervalDays) ||
    baseIntervalDays < MIN_INTERVAL_DAYS ||
    baseIntervalDays > MAX_INTERVAL_DAYS
  ) {
    return {
      ok: false,
      error: `Choose a whole-number review interval from ${MIN_INTERVAL_DAYS} to ${MAX_INTERVAL_DAYS} days.`,
    }
  }
  return { ok: true, error: null }
}

export function createPalace(params: {
  concepts: string[]
  scale: number
  strength: number
  baseIntervalDays: number
  immersive: boolean
  customLocations: string
  now?: Date
}): MemoryPalace {
  const now = params.now ?? new Date()
  const nowIso = now.toISOString()
  const safeScale = clampScale(params.scale)
  const safeStrength = clampStrength(params.strength)
  const locations = getLocations(safeScale, params.customLocations)

  return {
    version: 2,
    createdAt: nowIso,
    scale: safeScale,
    strength: safeStrength,
    baseIntervalDays: params.baseIntervalDays,
    immersive: params.immersive,
    customLocations: params.customLocations,
    items: params.concepts.map((concept, index) => ({
      id: `item-${index}`,
      concept,
      room: locations[index].room,
      location: locations[index].name,
      association: makeAssociation(concept, locations[index].name, safeStrength),
      streak: 0,
      dueAt: nowIso,
      lastReviewedAt: null,
    })),
  }
}

export function isItemDue(item: PalaceItem, nowMs: number = Date.now()): boolean {
  return Date.parse(item.dueAt) <= nowMs
}

export function computeNextReviewInterval(
  baseIntervalDays: number,
  currentStreak: number,
  remembered: boolean
): { nextDays: number; nextStreak: number } {
  if (!remembered) {
    return { nextDays: 1, nextStreak: 0 }
  }
  const safeBase = Math.max(
    MIN_INTERVAL_DAYS,
    Math.min(MAX_INTERVAL_DAYS, Math.round(baseIntervalDays))
  )
  const safeStreak = Math.max(0, Math.floor(currentStreak))
  const nextDays = Math.min(
    MAX_SCHEDULE_INTERVAL_DAYS,
    safeBase * 2 ** Math.min(safeStreak, 8)
  )
  return {
    nextDays,
    nextStreak: safeStreak + 1,
  }
}

export function dateAfterDays(days: number, from: Date = new Date()): string {
  const d = new Date(from.getTime())
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString()
}

export function applyItemReview(
  item: PalaceItem,
  baseIntervalDays: number,
  remembered: boolean,
  now: Date = new Date()
): { updated: PalaceItem; nextDays: number } {
  const { nextDays, nextStreak } = computeNextReviewInterval(
    baseIntervalDays,
    item.streak,
    remembered
  )
  return {
    nextDays,
    updated: {
      ...item,
      streak: nextStreak,
      dueAt: dateAfterDays(nextDays, now),
      lastReviewedAt: now.toISOString(),
    },
  }
}

export function sanitizeAssociationText(text: string): string {
  return text.trim().slice(0, MAX_ASSOCIATION_LENGTH)
}

export function summarizePalace(
  palace: MemoryPalace,
  nowMs: number = Date.now()
): PalaceSummary {
  let dueCount = 0
  let masteredCount = 0
  for (const item of palace.items) {
    if (isItemDue(item, nowMs)) dueCount += 1
    if (item.streak >= MASTERED_STREAK) masteredCount += 1
  }
  return {
    total: palace.items.length,
    dueCount,
    masteredCount,
  }
}

export function groupItemsByRoom(
  items: PalaceItem[],
  dueOnly: boolean,
  nowMs: number = Date.now()
): RoomGroup[] {
  const groups: RoomGroup[] = []
  let currentGroup: RoomGroup | null = null

  items.forEach((item, index) => {
    if (dueOnly && !isItemDue(item, nowMs)) return
    if (!currentGroup || currentGroup.room !== item.room) {
      currentGroup = { room: item.room, items: [] }
      groups.push(currentGroup)
    }
    currentGroup.items.push({ item, routeIndex: index + 1 })
  })

  return groups
}

function isIntInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
}

/**
 * Validates a raw JSON string restored from localStorage against the v2 schema.
 */
export function parseSavedPalace(raw: string | null): MemoryPalace | null {
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    const s = parsed as Record<string, unknown>
    if (
      s.version !== 2 ||
      !isIntInRange(s.scale, MIN_SCALE, MAX_SCALE) ||
      !isIntInRange(s.strength, MIN_STRENGTH, MAX_STRENGTH) ||
      !isIntInRange(s.baseIntervalDays, MIN_INTERVAL_DAYS, MAX_INTERVAL_DAYS) ||
      typeof s.customLocations !== 'string' ||
      !Array.isArray(s.items) ||
      s.items.length > MAX_SAVED_ITEMS
    ) {
      return null
    }

    const validItems: PalaceItem[] = []
    for (const entry of s.items) {
      if (!entry || typeof entry !== 'object') return null
      const item = entry as Record<string, unknown>
      if (
        typeof item.id !== 'string' ||
        typeof item.concept !== 'string' ||
        typeof item.room !== 'string' ||
        typeof item.location !== 'string' ||
        typeof item.association !== 'string' ||
        typeof item.streak !== 'number' ||
        !Number.isInteger(item.streak) ||
        item.streak < 0 ||
        typeof item.dueAt !== 'string' ||
        !Number.isFinite(Date.parse(item.dueAt))
      ) {
        return null
      }
      const lastReviewedAt =
        typeof item.lastReviewedAt === 'string' && Number.isFinite(Date.parse(item.lastReviewedAt))
          ? item.lastReviewedAt
          : null
      validItems.push({
        id: item.id,
        concept: item.concept,
        room: item.room,
        location: item.location,
        association: item.association,
        streak: item.streak,
        dueAt: item.dueAt,
        lastReviewedAt,
      })
    }

    return {
      version: 2,
      createdAt:
        typeof s.createdAt === 'string' && Number.isFinite(Date.parse(s.createdAt))
          ? s.createdAt
          : new Date().toISOString(),
      scale: s.scale,
      strength: s.strength,
      baseIntervalDays: s.baseIntervalDays,
      immersive: Boolean(s.immersive),
      customLocations: s.customLocations,
      items: validItems,
    }
  } catch {
    return null
  }
}
