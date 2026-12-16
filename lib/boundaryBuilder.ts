// lib/boundaryBuilder.ts
// Pure domain engine for The Guilt-Free Boundary Builder.
// Intent-detection regex catalogue, tone-template library, pushback library,
// greeting/sign-off matrix, and placeholder filler are ported verbatim from
// raw-standalone-templates/guilt-free-boundary-builder/index.html.

export const BOUNDARY_STORAGE_KEY = 'sor7ed.boundary.v1'
export const SITUATION_MIN_LENGTH = 15
export const SITUATION_MAX_LENGTH = 2000
export const NAME_MAX_LENGTH = 100

export const RELATIONSHIPS = [
  'family',
  'friend',
  'partner',
  'colleague',
  'boss',
  'client',
  'acquaintance',
] as const

export type Relationship = (typeof RELATIONSHIPS)[number]

export const CHANNELS = ['email', 'text', 'verbal'] as const
export type Channel = (typeof CHANNELS)[number]

export const TONES = ['softer', 'neutral', 'firmer'] as const
export type Tone = (typeof TONES)[number]

export const INTENTS = [
  'expensive_invite',
  'cancel_plans',
  'extra_work',
  'family_obligation',
  'lend_money',
  'unpaid_labour',
  'reduce_contact',
  'guilt_trip',
  'end_relationship',
  'generic_decline',
] as const

export type Intent = (typeof INTENTS)[number]

export type Reason =
  | 'financial'
  | 'capacity'
  | 'preference'
  | 'wellbeing'
  | 'unspecified'

export interface BoundaryContext {
  situation: string
  relationship: Relationship
  channel: Channel
  theirName: string
  yourName: string
  intent: Intent
  reason: Reason
}

export interface BoundaryDrafts {
  softer: string
  neutral: string
  firmer: string
  noExplain: string
}

export interface PushbackItem {
  q: string
  a: string
}

export interface BoundaryResult {
  id: string
  ctx: BoundaryContext
  intent: Intent
  drafts: BoundaryDrafts
  pushback: PushbackItem[]
  source: 'llm' | 'template'
  createdAt: string
}

export interface BoundaryInput {
  situation: string
  relationship: Relationship
  channel: Channel
  theirName?: string
  yourName?: string
}

export interface ExampleScenario {
  key: string
  label: string
  situation: string
  relationship: Relationship
  channel: Channel
  theirName: string
}

export const EXAMPLES: ExampleScenario[] = [
  {
    key: 'expensive_invite',
    label: 'Expensive invite',
    situation:
      "My sister has invited me to her hen do in Portugal in September. Flights, hotel, activities — it's £800 minimum. I can't afford it and honestly don't want to go. She'll be upset. I've been putting off replying for a week.",
    relationship: 'family',
    channel: 'text',
    theirName: 'Meg',
  },
  {
    key: 'cancel_plans',
    label: 'Cancel plans',
    situation:
      "I made dinner plans with Priya for Saturday but I'm completely wrecked from the week and I'll be terrible company. I've cancelled on her before. I feel guilty asking again.",
    relationship: 'friend',
    channel: 'text',
    theirName: 'Priya',
  },
  {
    key: 'extra_work',
    label: 'Extra work',
    situation:
      "My manager just messaged asking if I can take on another project on top of the two I'm already delivering. I know if I say yes I'll burn out again. Last time I said no I felt weird about it for weeks.",
    relationship: 'boss',
    channel: 'text',
    theirName: 'Alex',
  },
  {
    key: 'family_obligation',
    label: 'Family obligation',
    situation:
      "Mum is expecting me at Sunday lunch every week and it's become an obligation. I need one Sunday to myself. I don't want a big conversation about it, I just need to say I'm not coming this weekend.",
    relationship: 'family',
    channel: 'text',
    theirName: 'Mum',
  },
  {
    key: 'lend_money',
    label: 'Lend money',
    situation:
      "My friend Jamie has asked to borrow £300 until next month. He's borrowed before and taken a long time to pay back. I can afford to lose it but I don't want to lend it again and I don't want to lie about why.",
    relationship: 'friend',
    channel: 'text',
    theirName: 'Jamie',
  },
  {
    key: 'unpaid_labour',
    label: 'Unpaid favour',
    situation:
      "The school PTA keeps asking me to run the summer fair again this year. I ran it the last two years and it's a huge unpaid time sink. I want to say no without it becoming a whole thing.",
    relationship: 'acquaintance',
    channel: 'email',
    theirName: 'Sarah',
  },
  {
    key: 'reduce_contact',
    label: 'Reduce contact',
    situation:
      "There's a friend I've drifted from and every time we meet up I leave feeling drained. I don't want to end the friendship dramatically but I need to stop replying quickly and stop initiating.",
    relationship: 'friend',
    channel: 'text',
    theirName: 'Chris',
  },
  {
    key: 'guilt_trip',
    label: 'Guilt-tripping reply',
    situation:
      "I told my mum I couldn't come to a family dinner and she replied 'That's fine, I'll just tell everyone you're too busy for family again.' I don't want to apologise but I also don't want to escalate.",
    relationship: 'family',
    channel: 'text',
    theirName: 'Mum',
  },
]

export const INTENT_LABELS: Record<Intent, string> = {
  expensive_invite: 'Declining an expensive invite',
  cancel_plans: 'Cancelling plans',
  extra_work: 'Turning down extra work',
  family_obligation: 'Declining a family obligation',
  lend_money: 'Saying no to lending money',
  unpaid_labour: 'Declining unpaid labour',
  reduce_contact: 'Reducing contact',
  guilt_trip: 'Responding to guilt-tripping',
  end_relationship: 'Ending contact',
  generic_decline: 'Declining a request',
}

export const RELATIONSHIP_LABELS: Record<Relationship, string> = {
  family: 'Family',
  friend: 'Friend',
  partner: 'Partner',
  colleague: 'Colleague',
  boss: 'Boss',
  client: 'Client',
  acquaintance: 'Acquaintance',
}

export const CHANNEL_LABELS: Record<Channel, string> = {
  email: 'Email',
  text: 'Text',
  verbal: 'Verbal script',
}

export const TONE_META: Record<Tone, { label: string; description: string }> = {
  softer: {
    label: 'Softer',
    description: 'Warm, considers their feelings, keeps the door open.',
  },
  neutral: {
    label: 'Neutral',
    description: 'Clear, polite, no over-explaining.',
  },
  firmer: {
    label: 'Firmer',
    description: 'Direct. No apology, no wiggle room.',
  },
}

export const REASSURANCE: Record<Intent, { lead: string; emphasis: string }> = {
  expensive_invite: {
    lead: "You're not being cheap. You're being ",
    emphasis: 'honest about what you can afford.',
  },
  cancel_plans: {
    lead: "You're not letting them down. You're ",
    emphasis: 'being honest about your capacity.',
  },
  extra_work: {
    lead: "You're not being unhelpful. You're ",
    emphasis: 'protecting the quality of your existing work.',
  },
  family_obligation: {
    lead: "You're not a bad daughter/son/sibling. You're ",
    emphasis: 'a person with limited weekends.',
  },
  lend_money: {
    lead: 'Lending money is a favour, not an obligation. ',
    emphasis: "You're allowed to say no.",
  },
  unpaid_labour: {
    lead: "Doing it twice doesn't mean you owe them a third. ",
    emphasis: 'Someone else can step up.',
  },
  reduce_contact: {
    lead: 'Friendships change. Quiet stepping back is ',
    emphasis: 'a kind way to do it.',
  },
  guilt_trip: {
    lead: "You don't have to match their reaction. ",
    emphasis: 'Calm honesty ends the loop.',
  },
  end_relationship: {
    lead: "You're allowed to end things that aren't good for you. ",
    emphasis: "You don't need permission.",
  },
  generic_decline: {
    lead: '"No" is a full sentence. ',
    emphasis: "You don't owe them a reason.",
  },
}

// Detect intent from the situation text.
// Order matters — first match wins. More-specific patterns MUST come before
// broader ones (e.g. expensive_invite before lend_money, because a hen-do
// situation naturally mentions £ amounts and would otherwise be misclassified).
export function detectIntent(text: string): Intent {
  const t = text.toLowerCase()
  if (
    /hen do|stag do|wedding|birthday|christening|baby shower|invit|holiday|trip abroad|destination/.test(
      t
    )
  ) {
    return 'expensive_invite'
  }
  if (/\b(borrow|lend|loan|pay me back|paid me back|owe me|iou)\b/.test(t)) {
    return 'lend_money'
  }
  if (
    /cancel|not up to|too tired|exhausted|reschedul|rain check|bail on|pull out/.test(
      t
    )
  ) {
    return 'cancel_plans'
  }
  if (
    /project|task|deadline|take on|extra|another|deliver|workload|overtime/.test(
      t
    ) &&
    /(boss|manager|work|team|colleague|client|office|job)/.test(t)
  ) {
    return 'extra_work'
  }
  if (
    /sunday lunch|family dinner|obligation|every week|every sunday|every weekend|expect(ed|s|ing)? me/.test(
      t
    )
  ) {
    return 'family_obligation'
  }
  if (
    /pta|volunteer|help out|favour|committee|run the|organise|coordinate|host/.test(
      t
    )
  ) {
    return 'unpaid_labour'
  }
  if (
    /drift|drain|reduce contact|less contact|stop replying|distance|space from|scaling back/.test(
      t
    )
  ) {
    return 'reduce_contact'
  }
  if (
    /end (the )?friendship|end (the )?relationship|stop being friends|cut (them|him|her) off|no contact/.test(
      t
    )
  ) {
    return 'end_relationship'
  }
  if (
    /guilt|passive.?aggressive|manipulat|silent treatment|\balways\b|\bnever\b|too busy for|selfish/.test(
      t
    )
  ) {
    return 'guilt_trip'
  }
  return 'generic_decline'
}

export function inferReason(text: string): Reason {
  const t = text.toLowerCase()
  if (/can'?t afford|expensive|£|money|broke|skint/.test(t)) return 'financial'
  if (/exhaust|tired|burnt out|drained|wrecked|no energy|shattered/.test(t)) {
    return 'capacity'
  }
  if (/don'?t want|not up for|not into|don'?t enjoy/.test(t)) return 'preference'
  if (/anxious|scared|overwhelm|too much/.test(t)) return 'wellbeing'
  return 'unspecified'
}

// Soft safety signal for high-risk situations (abuse, violence, self-harm).
// Never blocks the user; surfaces calm UK/international support details.
export function hasSafetyFlag(text: string): boolean {
  const t = text.toLowerCase()
  return /\b(abus(e|ive|ing)|violen(t|ce)|hit(ting)? me|threaten(ed|ing)? me|stalk(ing|er)|self[- ]?harm|suicid(e|al)|unsafe at home|afraid (of|for my safety)|hurt myself)\b/.test(
    t
  )
}

export function greeting(
  relationship: Relationship,
  channel: Channel,
  theirName: string
): string {
  const name = theirName ? theirName.trim() : ''
  if (channel === 'email') {
    if (['boss', 'client', 'colleague'].includes(relationship)) {
      return `Hi ${name || '[Name]'},`
    }
    if (relationship === 'family' && !name) return 'Hi,'
    return `Hi ${name || '[Name]'},`
  }
  if (channel === 'verbal') {
    return name ? `Hey ${name} —` : 'Hey —'
  }
  return name ? `Hey ${name},` : 'Hey,'
}

export function signoff(
  relationship: Relationship,
  channel: Channel,
  yourName: string
): string {
  if (channel === 'verbal') return ''
  const name = yourName ? yourName.trim() : ''
  if (channel === 'email') {
    if (['boss', 'client', 'colleague'].includes(relationship)) {
      return `\n\nBest,\n${name || '[Your name]'}`
    }
    return `\n\nLove,\n${name || '[Your name]'}`
  }
  return name ? `\n\nx ${name}` : '\n\nx'
}

type TemplateFn = (args: { name: string; channel: Channel }) => string

export const TEMPLATES: Record<Intent, Record<Tone, TemplateFn>> = {
  expensive_invite: {
    softer: ({ channel }) =>
      channel === 'verbal'
        ? "Something I wanted to talk to you about — I've been sitting with the {event} invite and I'm so sorry, I can't come. Money's really tight right now and I don't want to say yes and then be stressed the whole time. It's got nothing to do with wanting to be there for you — I really do. Can we plan something smaller, just us, so I can properly celebrate you?"
        : "I've been sitting with this and I'm so sorry — I can't come to {event}. Money's honestly tight right now and I don't want to say yes and end up stressed about it the whole time. Nothing to do with how much I love you or want to celebrate. Can we do something just the two of us instead? I really want to.",
    neutral: ({ channel }) =>
      channel === 'verbal'
        ? "About {event} — I'm not going to be able to come. It's out of my budget this year. I'd love to celebrate with you separately though — let's find a date."
        : "Thank you so much for the invite. Really honoured. I'm not going to be able to make {event} — it's out of my budget this year. Would love to celebrate with you separately, let me know what works.",
    firmer: ({ channel }) =>
      channel === 'verbal'
        ? "I'm not coming to {event}. I can't afford it and I'm not going to stretch for something this size. I hope it's brilliant."
        : "I've thought about it and I'm not coming to {event}. It's not in my budget and I'm not going to stretch for it. I hope you have the best time.",
  },
  cancel_plans: {
    softer: () =>
      "I'm so sorry to do this — can we push tonight/{day}? I'm running on empty and I'd be rubbish company. I really do want to see you, just not when I'm like this. Free {alt} if that works?",
    neutral: () =>
      "I need to rain-check {day}. I'm knackered from the week and won't be great company. Free {alt} — does that work?",
    firmer: () =>
      "Not going to make {day} — I need a night in. Let's find another date in a couple of weeks.",
  },
  extra_work: {
    softer: () =>
      "Thanks for thinking of me for this. I want to be honest — I'm at capacity with {current} and I don't think I can take on another project without something slipping. Happy to talk through priorities if it's helpful, but I don't think I can add this on top.",
    neutral: () =>
      "Thanks for the offer. I'm going to say no on this one — I'm already delivering {current} and adding more would put the quality at risk. Happy to revisit next quarter if it's still on the table.",
    firmer: () =>
      "I can't take this one on. I'm at capacity. If it needs to happen, I'd want to hand off one of my existing projects — let me know if that's an option.",
  },
  family_obligation: {
    softer: () =>
      "Just a heads-up — I won't make it this Sunday. Nothing's wrong, I just need a quiet weekend to myself. See you the Sunday after? Love you.",
    neutral: () =>
      "I'm not coming this Sunday — I need a weekend at home. See you next week.",
    firmer: () =>
      "I'm not coming Sunday. I'll see you when I next see you — likely the following week.",
  },
  lend_money: {
    softer: () =>
      "I've thought about it and I'm going to say no this time. It's not about the amount — I just need to keep money and friendship separate at the moment. I hope you find another way to bridge it, and let me know if there's anything else I can do.",
    neutral: () =>
      "I'm not going to lend the money this time. I know it's awkward — I just don't want money to be a thing between us. Hope you get sorted.",
    firmer: () => "I'm not lending money at the moment. Sorry.",
  },
  unpaid_labour: {
    softer: () =>
      "Thank you so much for asking — it means a lot that you thought of me. I'm not going to be able to run it this year. It's been a lot the last two years and I need to step back. I'll cheer from the sidelines though — happy to hand over what I know to whoever picks it up.",
    neutral: () =>
      "Thanks for asking. I won't be running the fair this year. Happy to brief whoever takes it on, but I can't lead it again.",
    firmer: () =>
      "I'm not running the fair this year. Someone else will need to take it on.",
  },
  reduce_contact: {
    softer: () =>
      "Hey — I've been a bit slower to reply recently and I wanted to be honest rather than let it feel weird. I'm just at a stretched point and I'm being more careful about my energy in general. Not about you — just where I am. Hope you're doing okay.",
    neutral: () =>
      "Hey — quick honest note. I'm going to be slower to reply and quieter for a bit. Nothing dramatic, I'm just protecting my time. Hope things are good with you.",
    firmer: () =>
      "Hey — I've been meaning to say. I'm scaling back socially at the moment and I'll be quieter than usual. Hope you're well.",
  },
  guilt_trip: {
    softer: () =>
      "That's not fair. I know you're disappointed and I'm sorry it lands like that. It's not about being too busy for family — I just can't come this time. I love you and I'll see you soon.",
    neutral: () =>
      "I'm not going to argue about this. I can't come this time. Please don't frame it as me not caring about family — it's just one dinner.",
    firmer: () =>
      "I'm not engaging with that. I can't come. We can talk when it's not framed like this.",
  },
  end_relationship: {
    softer: () =>
      "I've been thinking a lot and I want to be honest with you. Our friendship hasn't been feeling good to either of us for a while and I don't think I have the energy to keep it going. I'm not angry — I just need to step back. I wish you well.",
    neutral: () =>
      "I don't think this friendship is working for either of us anymore. I'm going to step back. I hope you're well.",
    firmer: () => "I'm ending contact. Please don't get in touch.",
  },
  generic_decline: {
    softer: () =>
      "Thank you so much for asking / including me — really appreciate it. I'm going to have to say no this time. It's not the right thing for me at the moment. Hope it all goes brilliantly.",
    neutral: () =>
      "Thanks for asking. I'm going to say no this time. Hope it goes well.",
    firmer: () => "I can't do this. Sorry.",
  },
}

export const NO_EXPLANATION: Record<Channel, string> = {
  text: "Can't do this one — sorry.",
  email: "Thanks for asking, but I'm going to pass on this. All the best.",
  verbal: 'Not this time. Thanks though.',
}

export const PUSHBACK: Record<Intent, PushbackItem[]> = {
  expensive_invite: [
    {
      q: "But it wouldn't be the same without you.",
      a: "I love that you feel that way. I'm still not coming — but I'll celebrate you separately, properly.",
    },
    {
      q: "Can't you just put it on a credit card?",
      a: "I've decided I'm not adding to debt for this. It's not the right choice for me right now.",
    },
    {
      q: 'Everyone else is coming.',
      a: "I understand. My answer's still the same.",
    },
  ],
  cancel_plans: [
    {
      q: 'You always do this.',
      a: "Fair — I know I've cancelled before. I'm sorry. Can we find another date now while I've got my calendar open?",
    },
    {
      q: 'Can you not just push through?',
      a: "I could, but I'd be no fun and I'd regret it tomorrow. Rain check is better for both of us.",
    },
  ],
  extra_work: [
    {
      q: "Everyone's stretched — can you just fit it in?",
      a: "I hear that. I'm being straight with you — if I add this, one of the other projects slips. Which one would you like me to deprioritise?",
    },
    {
      q: "It's high visibility — good for your profile.",
      a: "Appreciate that. My answer's the same — I don't have the capacity to do it well right now.",
    },
  ],
  family_obligation: [
    {
      q: 'Everyone will be asking about you.',
      a: "Tell them I said hi. I'll see them another time.",
    },
    {
      q: "You don't come round enough as it is.",
      a: "I hear that. I'm still not coming this Sunday. Let's find a time that actually works for me too.",
    },
  ],
  lend_money: [
    {
      q: "I'll pay you back this time I promise.",
      a: "I believe you. I'm still not going to lend it.",
    },
    {
      q: 'You have it though — you said so.',
      a: "Having it and lending it are different things. My answer's the same.",
    },
  ],
  unpaid_labour: [
    {
      q: 'No one else knows how to do it.',
      a: "I'm happy to brief whoever takes it on. I'm not going to lead it again.",
    },
    {
      q: "It'll fall apart without you.",
      a: "Then it might need to be smaller this year. I'm not able to run it.",
    },
  ],
  reduce_contact: [
    {
      q: 'Have I done something?',
      a: 'No, honestly. This is about my capacity, not about you.',
    },
    {
      q: "You're being distant.",
      a: "I am, deliberately, at the moment. I'll be back in touch when I've got more to give.",
    },
  ],
  guilt_trip: [
    {
      q: "Fine, don't come then, we're used to it.",
      a: "That's not fair. I'll come when I can. I'm not going to argue about this one.",
    },
    {
      q: 'After everything I do for you?',
      a: "I know you do a lot. This isn't about that. I still can't come this time.",
    },
  ],
  end_relationship: [
    {
      q: 'Can we just talk about this?',
      a: "I've said what I need to say. I'm not going to keep going over it.",
    },
  ],
  generic_decline: [
    {
      q: "Are you sure? It's really no trouble.",
      a: "I'm sure — thank you. My answer's the same.",
    },
    {
      q: 'Why not?',
      a: "I don't owe you a reason, but the short version is: it's not right for me right now.",
    },
  ],
}

export function fillPlaceholders(
  body: string,
  ctx: Pick<BoundaryContext, 'situation'>
): string {
  const t = ctx.situation.toLowerCase()
  let event = 'this'
  if (/hen do/.test(t)) event = 'the hen do'
  else if (/wedding/.test(t)) event = 'the wedding'
  else if (/birthday/.test(t)) event = 'the birthday'
  else if (/holiday|trip/.test(t)) event = 'the trip'
  else if (/party/.test(t)) event = 'the party'

  let day = 'the plan'
  const dayMatch = t.match(
    /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|tonight|tomorrow|this weekend)\b/
  )
  if (dayMatch) day = dayMatch[1]

  let alt = 'next week'
  if (day === 'this weekend' || /weekend/.test(day)) alt = 'next weekend'

  let current = "what I'm already delivering"
  const currentMatch = t.match(/(two|three|four|the) projects?/)
  if (currentMatch) current = currentMatch[0]

  return body
    .replace(/\{event\}/g, event)
    .replace(/\{day\}/g, day)
    .replace(/\{alt\}/g, alt)
    .replace(/\{current\}/g, current)
}

export function buildDraft(
  intent: Intent,
  tone: Tone,
  ctx: BoundaryContext
): string {
  const templateFn = (TEMPLATES[intent] || TEMPLATES.generic_decline)[tone]
  const body = fillPlaceholders(
    templateFn({ name: ctx.theirName, channel: ctx.channel }),
    ctx
  )
  const greet = greeting(ctx.relationship, ctx.channel, ctx.theirName)
  const sign = signoff(ctx.relationship, ctx.channel, ctx.yourName)
  if (ctx.channel === 'verbal') return body
  return `${greet}\n\n${body}${sign}`
}

export function buildBoundaryContext(input: BoundaryInput): BoundaryContext {
  const situation = input.situation.trim()
  const theirName = (input.theirName ?? '').trim()
  const yourName = (input.yourName ?? '').trim()
  const intent = detectIntent(situation)
  const reason = inferReason(situation)
  return {
    situation,
    relationship: input.relationship,
    channel: input.channel,
    theirName,
    yourName,
    intent,
    reason,
  }
}

export function generateBoundaryOffline(
  input: BoundaryInput,
  now = Date.now()
): BoundaryResult {
  const ctx = buildBoundaryContext(input)
  const drafts: BoundaryDrafts = {
    softer: buildDraft(ctx.intent, 'softer', ctx),
    neutral: buildDraft(ctx.intent, 'neutral', ctx),
    firmer: buildDraft(ctx.intent, 'firmer', ctx),
    noExplain: NO_EXPLANATION[ctx.channel],
  }
  const pushback = (PUSHBACK[ctx.intent] || PUSHBACK.generic_decline).map(
    (item) => ({ q: item.q, a: item.a })
  )

  return {
    id: `b_${now}`,
    ctx,
    intent: ctx.intent,
    drafts,
    pushback,
    source: 'template',
    createdAt: new Date(now).toISOString(),
  }
}

const REGENERATE_VARIANTS: Record<Tone, Array<(body: string) => string>> = {
  softer: [
    (body) =>
      body
        .replace(/I'm so sorry/g, 'Really sorry')
        .replace(/really/g, 'genuinely'),
    (body) =>
      body.startsWith('Hey — I want to be honest')
        ? body
        : `Hey — I want to be honest with you. ${body}`,
    (body) => body.replace(/Hope /g, 'I hope '),
  ],
  neutral: [
    (body) =>
      body.replace(/Thanks/g, 'Thank you').replace(/Happy to/g, "I'm happy to"),
    (body) => body.replace(/going to say no/g, 'going to have to pass'),
  ],
  firmer: [
    (body) =>
      body
        .replace(/I can't/g, "I won't be able to")
        .replace(/Sorry\.?/g, '')
        .trim(),
    (body) => body.replace(/\bI'm\b/g, 'I am'),
  ],
}

export function regenerateToneOffline(
  currentDraft: string,
  tone: Tone,
  variantIndex?: number
): string {
  const list = REGENERATE_VARIANTS[tone]
  const index =
    typeof variantIndex === 'number'
      ? Math.abs(variantIndex) % list.length
      : Math.floor(Math.random() * list.length)
  return list[index](currentDraft)
}

export function countWords(text: string): number {
  const trimmed = text.trim()
  if (!trimmed) return 0
  return trimmed.split(/\s+/).length
}

export function isRelationship(value: unknown): value is Relationship {
  return (
    typeof value === 'string' &&
    (RELATIONSHIPS as readonly string[]).includes(value)
  )
}

export function isChannel(value: unknown): value is Channel {
  return (
    typeof value === 'string' && (CHANNELS as readonly string[]).includes(value)
  )
}

export function isTone(value: unknown): value is Tone {
  return typeof value === 'string' && (TONES as readonly string[]).includes(value)
}

export function buildBoundaryLlmMessages(
  ctx: BoundaryContext,
  fallback: BoundaryResult,
  regenerateTone?: Tone
): Array<{ role: 'system' | 'user'; content: string }> {
  const system = `You are SOR7ED's Guilt-Free Boundary Builder, a practical tool for neurodivergent and burnt-out adults.
Write clear, dignified, UK-English boundary messages tailored to the user's exact situation.

Rules:
- Use UK English spelling (organise, apologise, deprioritise, colour, favour).
- Match the requested channel:
  - email: natural greeting and sign-off appropriate for the relationship.
  - text: concise, natural text message with a short greeting and sign-off if appropriate.
  - verbal: spoken words only, no email greeting or sign-off.
- No guilt spirals, no over-explaining, no clinical jargon, no motivational waffle, no preaching.
- Return ONLY valid JSON matching the exact schema requested.`

  if (regenerateTone) {
    const user = `Vary the wording of the "${regenerateTone}" draft while keeping the exact same meaning, tone stance (${TONE_META[regenerateTone].description}), relationship (${RELATIONSHIP_LABELS[ctx.relationship]}), and channel (${CHANNEL_LABELS[ctx.channel]}).

Situation: ${ctx.situation}
Intent: ${INTENT_LABELS[ctx.intent]}
Reason: ${ctx.reason}
Recipient name: ${ctx.theirName || '(not given)'}
Sender name: ${ctx.yourName || '(not given)'}
Reference draft:
${fallback.drafts[regenerateTone]}

Return JSON: { "draft": "..." }`

    return [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ]
  }

  const user = `Draft three boundary messages (softer, neutral, firmer), one ultra-short "noExplain" version, and 2-3 realistic anticipated pushback replies tailored to this specific situation.

Situation: ${ctx.situation}
Detected intent: ${INTENT_LABELS[ctx.intent]}
Inferred reason: ${ctx.reason}
Relationship: ${RELATIONSHIP_LABELS[ctx.relationship]}
Channel: ${CHANNEL_LABELS[ctx.channel]}
Recipient name: ${ctx.theirName || '(not given)'}
Sender name: ${ctx.yourName || '(not given)'}

Use this reference output as your quality and tone benchmark (adapt closely to the specific details in the situation above):
${JSON.stringify({ drafts: fallback.drafts, pushback: fallback.pushback })}

Return JSON with this exact shape:
{
  "drafts": {
    "softer": "string",
    "neutral": "string",
    "firmer": "string",
    "noExplain": "string"
  },
  "pushback": [
    { "q": "what they might say (no surrounding quotes)", "a": "calm, clear reply" }
  ]
}`

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ]
}

function cleanString(value: unknown, maxLen: number): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > maxLen) return null
  return trimmed
}

export function parseBoundaryLlmOutput(
  rawContent: string,
  fallback: BoundaryResult
): BoundaryResult | null {
  try {
    const parsed: unknown = JSON.parse(rawContent)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return null
    }
    const obj = parsed as Record<string, unknown>
    if (
      typeof obj.drafts !== 'object' ||
      obj.drafts === null ||
      Array.isArray(obj.drafts)
    ) {
      return null
    }
    const d = obj.drafts as Record<string, unknown>
    const softer = cleanString(d.softer, 1500)
    const neutral = cleanString(d.neutral, 1500)
    const firmer = cleanString(d.firmer, 1500)
    const noExplain = cleanString(d.noExplain, 400)
    if (!softer || !neutral || !firmer || !noExplain) return null

    let pushback: PushbackItem[] = fallback.pushback
    if (Array.isArray(obj.pushback) && obj.pushback.length > 0) {
      const valid = obj.pushback
        .slice(0, 4)
        .map((item) => {
          if (typeof item !== 'object' || item === null || Array.isArray(item)) {
            return null
          }
          const rec = item as Record<string, unknown>
          const q = cleanString(rec.q, 300)?.replace(/^["“]|["”]$/g, '').trim()
          const a = cleanString(rec.a, 500)
          if (!q || !a) return null
          return { q, a }
        })
        .filter((item): item is PushbackItem => item !== null)
      if (valid.length > 0) pushback = valid
    }

    return {
      ...fallback,
      drafts: { softer, neutral, firmer, noExplain },
      pushback,
      source: 'llm',
    }
  } catch {
    return null
  }
}

export function parseRegenerateLlmOutput(rawContent: string): string | null {
  try {
    const parsed: unknown = JSON.parse(rawContent)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return null
    }
    const obj = parsed as Record<string, unknown>
    return cleanString(obj.draft, 1500)
  } catch {
    return null
  }
}
