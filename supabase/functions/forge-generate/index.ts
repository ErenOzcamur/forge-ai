// forge-generate: signed-in users turn a Turkish request or a sketch into a draft AppSpec. Saves nothing.
// Never log prompts, images, tokens or keys.
import { createClient } from '@supabase/supabase-js'
import { GenError, generate, parseRequest, readBody } from './core.ts'

const CORS = {
  // Auth is a bearer token, never a cookie, so any origin (https://localhost in Capacitor, web) may call.
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
  'access-control-allow-methods': 'POST, OPTIONS',
}
const DEADLINE_MS = { create: 23_000, edit: 23_000, sketch: 38_000 }

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } })

function publicKey(): string {
  const keys = Deno.env.get('SUPABASE_PUBLISHABLE_KEYS')
  const key = (keys && JSON.parse(keys).default) || Deno.env.get('SUPABASE_ANON_KEY')
  if (!key) throw new GenError('not_configured', 503)
  return key
}

async function handle(request: Request): Promise<Response> {
  const token = request.headers.get('authorization')?.replace(/^Bearer /i, '')
  if (!token) throw new GenError('unauthenticated', 401)
  const client = createClient(Deno.env.get('SUPABASE_URL')!, publicKey(), {
    // Capital A: supabase-js sets the same key; a second spelling is sent as "Bearer x, Bearer x" and rejected.
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data, error } = await client.auth.getUser(token)
  if (error || !data.user) throw new GenError('unauthenticated', 401)

  const apiKey = Deno.env.get('GEMINI_API_KEY')
  if (!apiKey) throw new GenError('not_configured', 503)

  let body: unknown
  try {
    body = JSON.parse(await readBody(request))
  } catch (cause) {
    throw cause instanceof GenError ? cause : new GenError('invalid_request', 400)
  }
  const input = parseRequest(body)

  const slot = await client.rpc('take_generation_slot')
  if (slot.error) {
    console.error(JSON.stringify({ event: 'rate_limit_error', code: slot.error.code }))
    throw new GenError('not_configured', 503)
  }
  if (slot.data !== true) throw new GenError('rate_limited', 429)

  const started = Date.now()
  const result = await generate(input, {
    apiKey,
    models: [Deno.env.get('GEMINI_MODEL') || 'gemini-3.5-flash-lite', Deno.env.get('GEMINI_FALLBACK_MODEL') || 'gemini-3.5-flash-lite'],
    signal: AbortSignal.any([request.signal, AbortSignal.timeout(DEADLINE_MS[input.task])]),
    fetch,
  })
  console.log(JSON.stringify({ event: 'generated', task: input.task, kind: result.kind, ms: Date.now() - started }))
  return reply(200, result)
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
  if (request.method !== 'POST') return reply(405, { error: 'invalid_request' })
  try {
    return await handle(request)
  } catch (error) {
    if (error instanceof GenError) return reply(error.status, { error: error.code })
    const name = error instanceof Error ? error.name : 'unknown'
    console.error(JSON.stringify({ event: 'unhandled', name }))
    return name === 'TimeoutError' || name === 'AbortError' ? reply(504, { error: 'timeout' }) : reply(500, { error: 'internal' })
  }
})
