import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire, Module } from 'node:module'
import { fileURLToPath } from 'node:url'
import * as boundaryLib from '../boundaryBuilder.ts'

const require = createRequire(import.meta.url)
const ts = require('typescript')

let NextRequest
let nextServerShim = null
try {
  ;({ NextRequest } = require('next/server'))
} catch {
  NextRequest = class extends Request {}
  nextServerShim = {
    NextRequest,
    NextResponse: {
      json(body, init = {}) {
        return new Response(JSON.stringify(body), {
          status: init.status ?? 200,
          headers: {
            'content-type': 'application/json',
            ...(init.headers || {}),
          },
        })
      },
    },
  }
}

const openaiUrl = 'https://api.openai.com/v1/chat/completions'
const sampleSituation =
  "My sister has invited me to her hen do in Portugal. It's £800 minimum and I can't afford it."

function loadRoute(verifyToolGrant = (_secret, _slug, grant) => grant === 'valid-grant') {
  const filename = fileURLToPath(
    new URL('../../app/api/tools/boundary-builder/route.ts', import.meta.url)
  )
  const compiled = ts.transpileModule(readFileSync(filename, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText
  const routeModule = new Module(filename)
  routeModule.filename = filename
  routeModule.paths = Module._nodeModulePaths(
    fileURLToPath(new URL('../../', import.meta.url))
  )
  routeModule.require = (id) => {
    if (id === 'next/server' && nextServerShim) return nextServerShim
    if (id === '@/lib/boundaryBuilder') return boundaryLib
    if (id === '@/lib/button/toolGrant') return { verifyToolGrant }
    return require(id)
  }
  routeModule._compile(compiled, filename)
  return routeModule.exports
}

function post(body) {
  return new NextRequest('https://planetsorted.com/api/tools/boundary-builder', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

if (ts && NextRequest) {
  test('POST /api/tools/boundary-builder falls back to template engine when OPENAI_API_KEY is missing', async () => {
    const prevKey = process.env.OPENAI_API_KEY
    const prevSecret = process.env.BUTTON_RELAY_SECRET
    delete process.env.OPENAI_API_KEY
    delete process.env.BUTTON_RELAY_SECRET
    try {
      const route = loadRoute()
      const res = await route.POST(
        post({
          situation: sampleSituation,
          relationship: 'family',
          channel: 'text',
          theirName: 'Meg',
        })
      )
      assert.equal(res.status, 200)
      assert.match(res.headers.get('cache-control'), /private.*no-store/)
      const data = await res.json()
      assert.equal(data.source, 'template')
      assert.equal(data.intent, 'expensive_invite')
      assert.ok(data.drafts.neutral.includes('Hey Meg,'))
    } finally {
      if (prevKey !== undefined) process.env.OPENAI_API_KEY = prevKey
      if (prevSecret !== undefined) process.env.BUTTON_RELAY_SECRET = prevSecret
    }
  })

  test('POST /api/tools/boundary-builder rejects missing grant when BUTTON_RELAY_SECRET is set', async () => {
    const prevSecret = process.env.BUTTON_RELAY_SECRET
    process.env.BUTTON_RELAY_SECRET = 'test-relay-secret-for-unit-test'
    try {
      const route = loadRoute()
      const res = await route.POST(
        post({
          situation: sampleSituation,
          relationship: 'family',
          channel: 'text',
        })
      )
      assert.equal(res.status, 401)
    } finally {
      if (prevSecret === undefined) delete process.env.BUTTON_RELAY_SECRET
      else process.env.BUTTON_RELAY_SECRET = prevSecret
    }
  })

  test('POST /api/tools/boundary-builder uses OpenAI primary path and falls back on error', async () => {
    const prevKey = process.env.OPENAI_API_KEY
    const prevSecret = process.env.BUTTON_RELAY_SECRET
    const prevFetch = globalThis.fetch
    process.env.OPENAI_API_KEY = 'fixture-openai-key'
    delete process.env.BUTTON_RELAY_SECRET
    let capturedBody = null

    globalThis.fetch = async (url, init) => {
      assert.equal(String(url), openaiUrl)
      capturedBody = JSON.parse(init.body)
      return Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify({
                drafts: {
                  softer: 'LLM softer draft',
                  neutral: 'LLM neutral draft',
                  firmer: 'LLM firmer draft',
                  noExplain: 'No thanks.',
                },
                pushback: [{ q: 'Really?', a: 'Yes, really.' }],
              }),
            },
          },
        ],
      })
    }

    try {
      const route = loadRoute()
      const res = await route.POST(
        post({
          situation: sampleSituation,
          relationship: 'family',
          channel: 'text',
          theirName: 'Meg',
        })
      )
      assert.equal(res.status, 200)
      assert.equal(capturedBody.model, 'gpt-6-luna')
      const data = await res.json()
      assert.equal(data.source, 'llm')
      assert.equal(data.drafts.neutral, 'LLM neutral draft')

      // Now simulate OpenAI failure -> transparent template fallback
      globalThis.fetch = async () => new Response('upstream error', { status: 503 })
      const fallbackRes = await route.POST(
        post({
          situation: sampleSituation,
          relationship: 'family',
          channel: 'text',
          theirName: 'Meg',
        })
      )
      assert.equal(fallbackRes.status, 200)
      const fallbackData = await fallbackRes.json()
      assert.equal(fallbackData.source, 'template')
    } finally {
      globalThis.fetch = prevFetch
      if (prevKey === undefined) delete process.env.OPENAI_API_KEY
      else process.env.OPENAI_API_KEY = prevKey
      if (prevSecret === undefined) delete process.env.BUTTON_RELAY_SECRET
      else process.env.BUTTON_RELAY_SECRET = prevSecret
    }
  })

  test('POST /api/tools/boundary-builder rejects short situations and invalid inputs with 400', async () => {
    const prevSecret = process.env.BUTTON_RELAY_SECRET
    delete process.env.BUTTON_RELAY_SECRET
    try {
      const route = loadRoute()
      for (const bad of [
        '{broken',
        {},
        { situation: 'too short', relationship: 'friend', channel: 'text' },
        { situation: sampleSituation, relationship: 'stranger', channel: 'text' },
        { situation: sampleSituation, relationship: 'friend', channel: 'fax' },
      ]) {
        const res = await route.POST(post(bad))
        assert.equal(res.status, 400)
      }
    } finally {
      if (prevSecret !== undefined) process.env.BUTTON_RELAY_SECRET = prevSecret
    }
  })
} else {
  test('route tests skipped when next/server is not installed', { skip: true }, () => {})
}
