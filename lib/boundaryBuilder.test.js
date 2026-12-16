import test from 'node:test'
import assert from 'node:assert/strict'
import {
  EXAMPLES,
  buildDraft,
  detectIntent,
  fillPlaceholders,
  generateBoundaryOffline,
  greeting,
  hasSafetyFlag,
  inferReason,
  parseBoundaryLlmOutput,
  parseRegenerateLlmOutput,
  regenerateToneOffline,
  signoff,
} from './boundaryBuilder.ts'
import {
  INTERACTIVE_TOOL_ROUTES,
  STANDALONE_ROUTES,
  getToolRoute,
} from './standaloneRoutes.ts'

test('detectIntent matches all 10 intents with priority ordering preserved', () => {
  // Expensive invite with £ amount must NOT be captured by lend_money
  assert.equal(
    detectIntent(
      "My sister invited me to her hen do in Portugal. It's £800 minimum and I can't afford it."
    ),
    'expensive_invite'
  )
  assert.equal(
    detectIntent('My friend Jamie asked to borrow £300 until next month.'),
    'lend_money'
  )
  assert.equal(
    detectIntent("I'm too tired for dinner on Saturday and need to cancel."),
    'cancel_plans'
  )
  assert.equal(
    detectIntent(
      'My manager asked if I can take on another project at work this week.'
    ),
    'extra_work'
  )
  assert.equal(
    detectIntent('Mum is expecting me at Sunday lunch every week.'),
    'family_obligation'
  )
  assert.equal(
    detectIntent('The school PTA keeps asking me to run the summer fair.'),
    'unpaid_labour'
  )
  assert.equal(
    detectIntent('I have drifted from a friend and leave feeling drained.'),
    'reduce_contact'
  )
  // End relationship must win over broader guilt-trip patterns ("always")
  assert.equal(
    detectIntent('I want to end the friendship because they always cross my limits.'),
    'end_relationship'
  )
  assert.equal(
    detectIntent(
      "She replied 'I'll tell everyone you're too busy for family again.'"
    ),
    'guilt_trip'
  )
  assert.equal(
    detectIntent('Someone asked me to join a book club next month.'),
    'generic_decline'
  )
})

test('all 8 example scenarios produce complete offline boundary results', () => {
  for (const example of EXAMPLES) {
    const result = generateBoundaryOffline({
      situation: example.situation,
      relationship: example.relationship,
      channel: example.channel,
      theirName: example.theirName,
    })
    assert.ok(result.drafts.softer.length > 10)
    assert.ok(result.drafts.neutral.length > 10)
    assert.ok(result.drafts.firmer.length > 10)
    assert.ok(result.drafts.noExplain.length > 5)
    assert.ok(result.pushback.length >= 1)
  }
})

test('inferReason identifies financial, capacity, preference, wellbeing, and unspecified', () => {
  assert.equal(inferReason("I can't afford £800 right now"), 'financial')
  assert.equal(inferReason("I'm completely wrecked and exhausted"), 'capacity')
  assert.equal(inferReason("I honestly don't want to go"), 'preference')
  assert.equal(inferReason("I'm feeling anxious and overwhelmed"), 'wellbeing')
  assert.equal(inferReason('It clashes with another commitment'), 'unspecified')
})

test('greeting and signoff follow the relationship and channel matrix', () => {
  assert.equal(greeting('boss', 'email', 'Alex'), 'Hi Alex,')
  assert.equal(greeting('boss', 'email', ''), 'Hi [Name],')
  assert.equal(greeting('family', 'email', ''), 'Hi,')
  assert.equal(greeting('friend', 'text', 'Priya'), 'Hey Priya,')
  assert.equal(greeting('friend', 'text', ''), 'Hey,')
  assert.equal(greeting('friend', 'verbal', 'Priya'), 'Hey Priya —')
  assert.equal(greeting('friend', 'verbal', ''), 'Hey —')

  assert.equal(signoff('boss', 'email', 'Sam'), '\n\nBest,\nSam')
  assert.equal(signoff('client', 'email', ''), '\n\nBest,\n[Your name]')
  assert.equal(signoff('family', 'email', 'Sam'), '\n\nLove,\nSam')
  assert.equal(signoff('friend', 'text', 'Sam'), '\n\nx Sam')
  assert.equal(signoff('friend', 'text', ''), '\n\nx')
  assert.equal(signoff('friend', 'verbal', 'Sam'), '')
})

test('fillPlaceholders replaces event, day, alt, and current with no leftover braces', () => {
  const filled = fillPlaceholders(
    "Can't come to {event} on {day}, free {alt}, busy with {current}.",
    {
      situation:
        'Hen do on Saturday while delivering two projects for my manager.',
    }
  )
  assert.equal(
    filled,
    "Can't come to the hen do on saturday, free next week, busy with two projects."
  )
  assert.equal(filled.includes('{'), false)
  assert.equal(filled.includes('}'), false)
})

test('buildDraft omits greeting and signoff for verbal scripts', () => {
  const result = generateBoundaryOffline({
    situation:
      "My sister invited me to her hen do in Portugal and it's £800 minimum.",
    relationship: 'family',
    channel: 'verbal',
    theirName: 'Meg',
    yourName: 'Sam',
  })
  assert.equal(result.source, 'template')
  assert.equal(result.drafts.neutral.startsWith('About the hen do'), true)
  assert.equal(result.drafts.neutral.includes('\n\nx'), false)
  assert.equal(result.drafts.noExplain, 'Not this time. Thanks though.')
  assert.ok(result.pushback.length >= 2)
  assert.equal(
    buildDraft('expensive_invite', 'neutral', result.ctx),
    result.drafts.neutral
  )
})

test('regenerateToneOffline returns a non-empty string for every tone', () => {
  assert.ok(
    regenerateToneOffline("I'm so sorry, I really can't.", 'softer', 0).includes(
      'Really sorry'
    )
  )
  assert.ok(
    regenerateToneOffline('Thanks. I am going to say no.', 'neutral', 1).includes(
      'going to have to pass'
    )
  )
  assert.ok(
    regenerateToneOffline("I can't do this. Sorry.", 'firmer', 0).includes(
      "I won't be able to"
    )
  )
})

test('hasSafetyFlag detects high-risk phrases without false positives on ordinary scenarios', () => {
  assert.equal(hasSafetyFlag('My partner is abusive and threatened me.'), true)
  assert.equal(hasSafetyFlag('I am having thoughts of self-harm.'), true)
  for (const example of EXAMPLES) {
    assert.equal(hasSafetyFlag(example.situation), false)
  }
})

test('parseBoundaryLlmOutput validates JSON and falls back cleanly on invalid payloads', () => {
  const fallback = generateBoundaryOffline({
    situation: EXAMPLES[0].situation,
    relationship: 'family',
    channel: 'text',
    theirName: 'Meg',
  })

  const valid = parseBoundaryLlmOutput(
    JSON.stringify({
      drafts: {
        softer: 'Softer custom draft',
        neutral: 'Neutral custom draft',
        firmer: 'Firmer custom draft',
        noExplain: 'Short no.',
      },
      pushback: [{ q: '"Why not?"', a: 'Because it is out of budget.' }],
    }),
    fallback
  )
  assert.ok(valid)
  assert.equal(valid.source, 'llm')
  assert.equal(valid.drafts.neutral, 'Neutral custom draft')
  assert.equal(valid.pushback[0].q, 'Why not?')

  assert.equal(parseBoundaryLlmOutput('{broken', fallback), null)
  assert.equal(parseBoundaryLlmOutput(JSON.stringify({ drafts: {} }), fallback), null)
  assert.equal(parseRegenerateLlmOutput(JSON.stringify({ draft: 'Fresh draft' })), 'Fresh draft')
  assert.equal(parseRegenerateLlmOutput(JSON.stringify({ draft: '   ' })), null)
})

test('guilt-free-boundary-builder is registered in standalone and interactive routes', () => {
  assert.equal(
    STANDALONE_ROUTES['guilt-free-boundary-builder'],
    '/guilt-free-boundary-builder'
  )
  assert.equal(
    INTERACTIVE_TOOL_ROUTES['guilt-free-boundary-builder'],
    '/embed/guilt-free-boundary-builder'
  )
  assert.equal(
    getToolRoute('guilt-free-boundary-builder'),
    '/embed/guilt-free-boundary-builder'
  )
})
