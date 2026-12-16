import test from 'node:test'
import assert from 'node:assert/strict'
import {
  autoSummaryForContents,
  buildContentsPreview,
  buildManifestCsv,
  buildQrCells,
  createDemoBoxes,
  levDistance,
  parseTypedContents,
  sanitizePersistedState,
  scoreMatch,
  searchBoxes,
  seedContentsFromFilename,
  splitVoiceTranscript,
} from './doomBoxDecoder.ts'

test('scoreMatch ranks exact item matches above substring, room, and summary hits', () => {
  const boxes = createDemoBoxes(new Date('2026-12-16T00:00:00.000Z'))
  const exact = scoreMatch('USB-C cable', boxes[0])
  assert.ok(exact.score >= 100)
  assert.ok(exact.hits.includes('USB-C cable'))

  const ranked = searchBoxes('charger', boxes)
  assert.equal(ranked.length, 1)
  assert.equal(ranked[0].box.number, 1)
  assert.deepEqual(ranked[0].hits, ['Spare phone charger (iPhone)'])
})

test('scoreMatch matches literal box numbers and typos via Levenshtein distance', () => {
  const boxes = createDemoBoxes(new Date('2026-12-16T00:00:00.000Z'))

  assert.equal(levDistance('wreth', 'wreath'), 1)
  const typo = searchBoxes('wreth', boxes)
  assert.equal(typo[0]?.box.number, 3)

  const byNum = searchBoxes('box 4', boxes)
  assert.equal(byNum[0]?.box.number, 4)

  const byPadded = searchBoxes('03', boxes)
  assert.equal(byPadded[0]?.box.number, 3)
  assert.equal(scoreMatch('02', boxes[1]).score, 80)
})

test('seedContentsFromFilename extracts known hints and falls back to editable placeholder', () => {
  assert.deepEqual(seedContentsFromFilename('IMG_spare_charger_cable.jpg'), ['Cables', 'Chargers'])
  assert.deepEqual(seedContentsFromFilename('xmas-decorations.png'), ['Christmas decorations'])
  assert.deepEqual(seedContentsFromFilename('IMG_4921.HEIC'), ['Item from photo (edit me)'])
})

test('splitVoiceTranscript and parseTypedContents normalise and deduplicate items', () => {
  assert.deepEqual(
    splitVoiceTranscript('spare charger, hdmi cable and USB-C cable. HDMI cable', ['USB-C cable']),
    ['Spare charger', 'Hdmi cable']
  )
  assert.deepEqual(
    parseTypedContents('passport photos\nold tax returns,  nhs letters  \n'),
    ['Passport photos', 'Old tax returns', 'Nhs letters']
  )
})

test('autoSummaryForContents and buildContentsPreview format item lists cleanly', () => {
  assert.equal(autoSummaryForContents([]), '')
  assert.equal(autoSummaryForContents(['Books']), 'Books')
  assert.equal(autoSummaryForContents(['Cables', 'Chargers']), 'Cables + Chargers')
  assert.equal(
    autoSummaryForContents(['Cables', 'Chargers', 'HDMI', 'Adapters']),
    'Cables + Chargers + 2 more'
  )

  const many = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
  assert.equal(buildContentsPreview(many), 'A · B · C · D · E · F · +2 more')
})

test('buildQrCells is deterministic for a given box number', () => {
  const first = buildQrCells(4)
  const second = buildQrCells(4)
  const other = buildQrCells(5)
  assert.deepEqual(first, second)
  assert.equal(first.size, 8)
  assert.ok(first.rects.length > 0)
  assert.notDeepEqual(first.rects, other.rects)
})

test('buildManifestCsv escapes quotes and formats columns', () => {
  const csv = buildManifestCsv([
    {
      id: 'b1',
      number: 3,
      room: 'Loft "North"',
      summary: 'Winter clothes',
      contents: ['Coat', 'Scarf'],
      photoDataUrl: null,
      createdAt: '2026-12-16T10:00:00.000Z',
    },
  ])
  const lines = csv.split('\n')
  assert.equal(lines[0], '"number","room","summary","contents","packed"')
  assert.equal(lines[1], '"03","Loft ""North""","Winter clothes","Coat | Scarf","2026-12-16"')
})

test('sanitizePersistedState rejects malformed entries and keeps valid boxes', () => {
  const clean = sanitizePersistedState({
    isPaid: true,
    nextNumber: 2,
    boxes: [
      null,
      { id: 'bad' },
      {
        id: 'ok_1',
        number: 4,
        room: 'Loft',
        summary: 'Books',
        contents: ['Novel', ''],
        photoDataUrl: 'javascript:alert(1)',
        createdAt: '2026-12-10T00:00:00.000Z',
      },
    ],
  })
  assert.equal(clean.isPaid, true)
  assert.equal(clean.boxes.length, 1)
  assert.equal(clean.boxes[0].photoDataUrl, null)
  assert.deepEqual(clean.boxes[0].contents, ['Novel'])
  assert.equal(clean.nextNumber, 5)
})
