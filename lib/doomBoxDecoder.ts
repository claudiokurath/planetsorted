export const STORAGE_KEY = 'sor7ed.doombox.v1'
export const FREE_LIMIT = 3

export const ROOM_SUGGESTIONS = [
  'Spare room',
  'Loft',
  'Under the stairs',
  'Garage',
  'Bedroom wardrobe',
  'Kitchen cupboard',
  'Hallway cupboard',
  'Shed',
] as const

export type CaptureMode = 'photo' | 'voice' | 'type'

export type DoomBoxScreen =
  | 'landing'
  | 'capture'
  | 'box-saved'
  | 'search'
  | 'boxes'
  | 'box-detail'
  | 'print-sheet'

export interface DoomBox {
  id: string
  number: number
  room: string
  summary: string
  contents: string[]
  photoDataUrl: string | null
  createdAt: string
}

export interface DoomBoxPersistedState {
  boxes: DoomBox[]
  nextNumber: number
  isPaid: boolean
}

export interface SearchMatchResult {
  score: number
  hits: string[]
}

export interface ScoredBox extends SearchMatchResult {
  box: DoomBox
}

export interface QrCell {
  x: number
  y: number
}

export interface QrMatrix {
  size: number
  cellSize: number
  rects: QrCell[]
}

export function capitalise(value: string): string {
  if (!value) return ''
  return value.charAt(0).toUpperCase() + value.slice(1)
}

export function formatBoxNumber(num: number): string {
  return String(num).padStart(2, '0')
}

export function buildContentsPreview(contents: string[], maxItems = 6): string {
  const head = contents.slice(0, maxItems).join(' · ')
  if (contents.length <= maxItems) return head
  return `${head} · +${contents.length - maxItems} more`
}

export function autoSummaryForContents(contents: string[]): string {
  if (contents.length === 0) return ''
  if (contents.length === 1) return contents[0]
  if (contents.length === 2) return contents.join(' + ')
  return `${contents.slice(0, 2).join(' + ')} + ${contents.length - 2} more`
}

/**
 * Light filename heuristic for photo capture seeding.
 * Ported verbatim from the Doom Box Decoder prototype.
 */
export function seedContentsFromFilename(filename: string): string[] {
  const guesses: string[] = []
  const clean = filename
    .toLowerCase()
    .replace(/\.[a-z0-9]+$/, '')
    .replace(/[_\-]+/g, ' ')

  if (/cable|wire|charger|cord/.test(clean)) guesses.push('Cables', 'Chargers')
  if (/winter|coat|jumper|scarf/.test(clean)) guesses.push('Winter clothes')
  if (/tax|paperwork|document/.test(clean)) guesses.push('Paperwork')
  if (/christmas|xmas|decoration/.test(clean)) guesses.push('Christmas decorations')
  if (/book/.test(clean)) guesses.push('Books')
  if (/tool/.test(clean)) guesses.push('Tools')
  if (/kitchen/.test(clean)) guesses.push('Kitchen bits')

  if (!guesses.length) guesses.push('Item from photo (edit me)')
  return guesses
}

/**
 * Splits a dictated voice transcript on commas, periods, or the word "and",
 * trims fragments > 1 char, capitalises, and deduplicates case-insensitively.
 */
export function splitVoiceTranscript(transcript: string, existing: string[] = []): string[] {
  const seen = new Set(existing.map((item) => item.toLowerCase()))
  const added: string[] = []
  const parts = transcript
    .split(/[,.]|\band\b/i)
    .map((s) => s.trim())
    .filter((s) => s.length > 1)

  for (const part of parts) {
    const formatted = capitalise(part)
    const key = formatted.toLowerCase()
    if (!seen.has(key)) {
      seen.add(key)
      added.push(formatted)
    }
  }
  return added
}

/**
 * Parses freeform typed contents split on newlines or commas.
 */
export function parseTypedContents(raw: string): string[] {
  return raw
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .map(capitalise)
}

/**
 * Levenshtein edit distance between two strings.
 */
export function levDistance(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length

  const dp: number[][] = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(0)
  )
  for (let i = 0; i <= a.length; i++) dp[i][0] = i
  for (let j = 0; j <= b.length; j++) dp[0][j] = j

  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost)
    }
  }
  return dp[a.length][b.length]
}

/**
 * Tuned fuzzy search scoring engine. Ported verbatim from the prototype.
 */
export function scoreMatch(query: string, box: DoomBox): SearchMatchResult {
  if (!query) return { score: 0, hits: [] }
  const q = query.toLowerCase().trim()
  if (!q) return { score: 0, hits: [] }

  const qTokens = q.split(/\s+/).filter(Boolean)
  let score = 0
  const hits = new Set<string>()

  // Item-level matches (strongest signal)
  for (const item of box.contents) {
    const lo = item.toLowerCase()
    if (lo === q) {
      score += 100
      hits.add(item)
      continue
    }
    if (lo.includes(q)) {
      score += 60
      hits.add(item)
      continue
    }
    let tokenHits = 0
    for (const t of qTokens) {
      if (lo.includes(t)) tokenHits++
    }
    if (tokenHits === qTokens.length && qTokens.length > 1) {
      score += 45
      hits.add(item)
    } else if (tokenHits > 0) {
      score += 20 * tokenHits
      hits.add(item)
    }
    // Levenshtein-adjacent match on tokens >= 4 chars
    for (const t of qTokens) {
      if (t.length >= 4 && levDistance(t, lo.slice(0, t.length + 2)) <= 1) {
        score += 10
        hits.add(item)
      }
    }
  }

  // Summary
  const sumLo = (box.summary || '').toLowerCase()
  if (sumLo.includes(q)) score += 25
  for (const t of qTokens) {
    if (sumLo.includes(t)) score += 8
  }

  // Room
  const roomLo = (box.room || '').toLowerCase()
  if (roomLo === q) score += 30
  else if (roomLo.includes(q)) score += 15
  for (const t of qTokens) {
    if (roomLo.includes(t)) score += 5
  }

  // Box number literal match
  if (
    q === String(box.number) ||
    q === formatBoxNumber(box.number) ||
    q === `box ${box.number}`
  ) {
    score += 80
  }

  return { score, hits: Array.from(hits) }
}

export function searchBoxes(query: string, boxes: DoomBox[]): ScoredBox[] {
  const trimmed = query.trim()
  if (!trimmed) return []
  return boxes
    .map((box) => ({ box, ...scoreMatch(trimmed, box) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
}

/**
 * Deterministic 8x8 visual glyph seeded by box number.
 * Visual marker only (not a scannable QR code).
 */
export function buildQrCells(seed: number): QrMatrix {
  const size = 8
  const cellSize = 6
  let rng = (((seed + 1) * 2654435761) >>> 0)
  const next = () => {
    rng ^= rng << 13
    rng ^= rng >>> 17
    rng ^= rng << 5
    return (rng >>> 0) / 0xffffffff
  }

  const rects: QrCell[] = []
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const corner =
        (x < 3 && y < 3) ||
        (x >= size - 3 && y < 3) ||
        (x < 3 && y >= size - 3)
      const on = corner
        ? (x + y) % 2 === 0 || x === 0 || y === 0 || x === 2 || y === 2
        : next() > 0.55
      if (on) rects.push({ x: x * cellSize, y: y * cellSize })
    }
  }
  return { size, cellSize, rects }
}

/**
 * Builds a CSV manifest of all logged boxes.
 */
export function buildManifestCsv(boxes: DoomBox[]): string {
  const rows: string[][] = [['number', 'room', 'summary', 'contents', 'packed']]
  for (const b of boxes) {
    const packedDate = Number.isNaN(Date.parse(b.createdAt))
      ? ''
      : new Date(b.createdAt).toISOString().slice(0, 10)
    rows.push([
      formatBoxNumber(b.number),
      b.room,
      b.summary,
      b.contents.join(' | '),
      packedDate,
    ])
  }
  return rows
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\n')
}

export function createDemoBoxes(now: Date = new Date()): DoomBox[] {
  const daysAgo = (days: number) =>
    new Date(now.getTime() - days * 86_400_000).toISOString()

  return [
    {
      id: 'demo_1',
      number: 1,
      room: 'Spare room',
      summary: 'Cables + old tech',
      contents: [
        'Spare phone charger (iPhone)',
        'USB-C cable',
        'Old iPhone 8',
        'Travel adapter (EU)',
        'Travel adapter (US)',
        'HDMI cable',
        'Bluetooth headphones (broken)',
      ],
      photoDataUrl: null,
      createdAt: daysAgo(120),
    },
    {
      id: 'demo_2',
      number: 2,
      room: 'Loft',
      summary: 'Winter clothes',
      contents: [
        'Wool jumper (grey)',
        'Wool jumper (navy)',
        'Winter coat',
        'Two scarves',
        'Ski gloves',
        'Thermal socks',
      ],
      photoDataUrl: null,
      createdAt: daysAgo(210),
    },
    {
      id: 'demo_3',
      number: 3,
      room: 'Under the stairs',
      summary: 'Christmas decorations',
      contents: [
        'Fairy lights x3',
        'Tree ornaments',
        'Wreath',
        'Christmas cards (unwritten)',
        'Stockings x4',
      ],
      photoDataUrl: null,
      createdAt: daysAgo(280),
    },
    {
      id: 'demo_4',
      number: 4,
      room: 'Spare room',
      summary: 'Paperwork + passport photos',
      contents: [
        'Passport photos (Feb 2024)',
        'Old tax returns 2022',
        'Old tax returns 2023',
        'NHS letters',
        'Council tax records',
        'Warranty documents',
      ],
      photoDataUrl: null,
      createdAt: daysAgo(60),
    },
    {
      id: 'demo_5',
      number: 5,
      room: 'Kitchen cupboard',
      summary: 'Rarely-used kitchen bits',
      contents: [
        'Ice cream scoop',
        'Melon baller',
        'Springform tin',
        'Pastry brush',
        'Kitchen scales (backup)',
        'Sushi mat',
      ],
      photoDataUrl: null,
      createdAt: daysAgo(30),
    },
  ]
}

export function sanitizePersistedState(raw: unknown): DoomBoxPersistedState {
  if (!raw || typeof raw !== 'object') {
    return { boxes: [], nextNumber: 1, isPaid: false }
  }
  const obj = raw as Record<string, unknown>
  const rawBoxes = Array.isArray(obj.boxes) ? obj.boxes : []
  const boxes: DoomBox[] = []

  for (const item of rawBoxes) {
    if (!item || typeof item !== 'object') continue
    const b = item as Record<string, unknown>
    if (typeof b.id !== 'string' || typeof b.number !== 'number' || !Number.isFinite(b.number)) {
      continue
    }
    const contents = Array.isArray(b.contents)
      ? b.contents.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
      : []
    boxes.push({
      id: b.id,
      number: Math.max(1, Math.floor(b.number)),
      room: typeof b.room === 'string' && b.room.trim() ? b.room : 'Unspecified',
      summary: typeof b.summary === 'string' ? b.summary : autoSummaryForContents(contents),
      contents,
      photoDataUrl: typeof b.photoDataUrl === 'string' && b.photoDataUrl.startsWith('data:image/')
        ? b.photoDataUrl
        : null,
      createdAt: typeof b.createdAt === 'string' && !Number.isNaN(Date.parse(b.createdAt))
        ? b.createdAt
        : new Date().toISOString(),
    })
  }

  const maxBoxNum = boxes.reduce((max, b) => Math.max(max, b.number), 0)
  const parsedNext =
    typeof obj.nextNumber === 'number' && Number.isFinite(obj.nextNumber)
      ? Math.floor(obj.nextNumber)
      : maxBoxNum + 1

  return {
    boxes,
    nextNumber: Math.max(maxBoxNum + 1, parsedNext, 1),
    isPaid: Boolean(obj.isPaid),
  }
}
