import { NextRequest, NextResponse } from 'next/server'
import { verifyToolGrant } from '@/lib/button/toolGrant'
import {
  NAME_MAX_LENGTH,
  SITUATION_MAX_LENGTH,
  SITUATION_MIN_LENGTH,
  buildBoundaryLlmMessages,
  generateBoundaryOffline,
  isChannel,
  isRelationship,
  isTone,
  parseBoundaryLlmOutput,
  parseRegenerateLlmOutput,
  regenerateToneOffline,
  type Channel,
  type Relationship,
  type Tone,
} from '@/lib/boundaryBuilder'

export const runtime = 'nodejs'

const TOOL_SLUG = 'guilt-free-boundary-builder'
const DEFAULT_MODEL = 'gpt-6-luna'
const GENERATION_TIMEOUT_MS = 20_000
const PRIVATE_HEADERS = { 'Cache-Control': 'private, no-store' }

function respond(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: PRIVATE_HEADERS })
}

/**
 * POST /api/tools/boundary-builder
 *
 * Primary path: generates three tone drafts, a no-explanation draft, and
 * anticipated pushback replies via OpenAI using the deterministic template
 * output as a few-shot benchmark.
 * Fallback path: if OpenAI is unconfigured, times out, or returns invalid JSON,
 * returns the deterministic template engine output so the user always gets
 * usable drafts without raw errors.
 */
export async function POST(req: NextRequest) {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return respond(
      { error: 'We could not read your request. Please try again.' },
      400
    )
  }

  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return respond(
      { error: 'Please describe your situation before drafting.' },
      400
    )
  }

  const input = body as Record<string, unknown>

  // Verify member tool grant when BUTTON_RELAY_SECRET is configured.
  const relaySecret = process.env.BUTTON_RELAY_SECRET?.trim()
  if (relaySecret) {
    const grant = typeof input.access === 'string' ? input.access : undefined
    if (!verifyToolGrant(relaySecret, TOOL_SLUG, grant)) {
      return respond(
        {
          error:
            'Your session link has expired. Reopen the tool from your SOR7ED library.',
        },
        401
      )
    }
  }

  if (typeof input.situation !== 'string') {
    return respond({ error: 'Please describe your situation as text.' }, 400)
  }
  if (input.situation.length > SITUATION_MAX_LENGTH) {
    return respond(
      { error: 'Please keep your situation to 2,000 characters or fewer.' },
      400
    )
  }
  const situation = input.situation.trim()
  if (situation.length < SITUATION_MIN_LENGTH) {
    return respond(
      {
        error:
          'Please write at least 15 characters so we have enough context to draft.',
      },
      400
    )
  }

  if (!isRelationship(input.relationship)) {
    return respond({ error: 'Please choose who this message is for.' }, 400)
  }
  if (!isChannel(input.channel)) {
    return respond({ error: 'Please choose how you are sending it.' }, 400)
  }

  if (input.theirName !== undefined && typeof input.theirName !== 'string') {
    return respond({ error: 'Recipient name must be plain text.' }, 400)
  }
  if (input.yourName !== undefined && typeof input.yourName !== 'string') {
    return respond({ error: 'Your name must be plain text.' }, 400)
  }
  const theirName = (input.theirName ?? '').trim()
  const yourName = (input.yourName ?? '').trim()
  if (theirName.length > NAME_MAX_LENGTH || yourName.length > NAME_MAX_LENGTH) {
    return respond(
      { error: 'Names must be 100 characters or fewer.' },
      400
    )
  }

  let regenerateTone: Tone | undefined
  if (input.regenerateTone !== undefined) {
    if (!isTone(input.regenerateTone)) {
      return respond({ error: 'Please choose a valid tone to regenerate.' }, 400)
    }
    regenerateTone = input.regenerateTone
  }

  const currentDraft =
    typeof input.currentDraft === 'string' && input.currentDraft.length <= 2000
      ? input.currentDraft.trim()
      : undefined

  const relationship: Relationship = input.relationship
  const channel: Channel = input.channel

  const fallback = generateBoundaryOffline({
    situation,
    relationship,
    channel,
    theirName,
    yourName,
  })

  const openaiKey = process.env.OPENAI_API_KEY?.trim()
  if (!openaiKey) {
    if (regenerateTone) {
      return respond({
        tone: regenerateTone,
        draft: regenerateToneOffline(
          currentDraft || fallback.drafts[regenerateTone],
          regenerateTone
        ),
        source: 'template',
      })
    }
    return respond(fallback)
  }

  const model = process.env.OPENAI_BOUNDARY_MODEL?.trim() || DEFAULT_MODEL
  const messages = buildBoundaryLlmMessages(
    fallback.ctx,
    fallback,
    regenerateTone
  )

  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${openaiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        response_format: { type: 'json_object' },
        max_tokens: regenerateTone ? 350 : 1100,
        temperature: regenerateTone ? 0.7 : 0.45,
      }),
      signal: AbortSignal.timeout(GENERATION_TIMEOUT_MS),
    })

    if (!res.ok) {
      console.warn('[boundary-builder] LLM request rejected', {
        status: res.status,
      })
    } else {
      const data = await res.json()
      const content: unknown = data?.choices?.[0]?.message?.content
      if (typeof content === 'string' && content.trim()) {
        if (regenerateTone) {
          const parsedDraft = parseRegenerateLlmOutput(content)
          if (parsedDraft) {
            return respond({
              tone: regenerateTone,
              draft: parsedDraft,
              source: 'llm',
            })
          }
        } else {
          const parsed = parseBoundaryLlmOutput(content, fallback)
          if (parsed) {
            return respond(parsed)
          }
        }
      }
    }
  } catch {
    console.warn('[boundary-builder] LLM unavailable, using template fallback')
  }

  if (regenerateTone) {
    return respond({
      tone: regenerateTone,
      draft: regenerateToneOffline(
        currentDraft || fallback.drafts[regenerateTone],
        regenerateTone
      ),
      source: 'template',
    })
  }
  return respond(fallback)
}
