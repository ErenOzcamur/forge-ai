// Pure parts of forge-generate: request validation, model output mapping, Gemini call with fallback and repair.
import { checkEdit, parseSpec } from '../../../src/core/spec'
import type { GenerateRequest, GenerateResult } from '../../../src/data/ai-types'
import { RESPONSE_SCHEMA, SYSTEM_PROMPT, userText } from './prompt'

export const MAX_PROMPT = 1200
export const MAX_IMAGE_BYTES = 1_500_000
/** Base64 image plus a spec and the prompt. */
export const MAX_BODY = 2_100_000

export type ErrorCode =
  | 'unauthenticated' | 'invalid_request' | 'too_large' | 'rate_limited' | 'quota'
  | 'not_configured' | 'model_failed' | 'invalid_output' | 'timeout' | 'internal'

export class GenError extends Error {
  constructor(readonly code: ErrorCode, readonly status: number) {
    super(code)
  }
}

const bad = () => new GenError('invalid_request', 400)
const tooLarge = () => new GenError('too_large', 413)

export function parseRequest(input: unknown): GenerateRequest {
  if (typeof input !== 'object' || input === null) throw bad()
  const body = input as Record<string, unknown>
  if (body.prompt !== undefined && typeof body.prompt !== 'string') throw bad()
  const prompt = (body.prompt ?? '').trim()
  if (prompt.length > MAX_PROMPT) throw tooLarge()

  const lang = body.lang === 'en' ? { lang: 'en' as const } : {}

  if (body.task === 'create') {
    if (!prompt) throw bad()
    return { task: 'create', prompt, ...lang }
  }
  if (body.task === 'edit') {
    const spec = parseSpec(body.spec)
    if (!prompt || !spec.ok) throw bad()
    return { task: 'edit', prompt, spec: spec.spec, ...lang }
  }
  if (body.task === 'sketch') {
    const image = body.imageBase64
    if (body.mimeType !== 'image/jpeg' || typeof image !== 'string') throw bad()
    if (image.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4) throw tooLarge()
    // "/9j/" is the base64 form of the JPEG magic bytes FF D8 FF.
    if (!image.startsWith('/9j/') || image.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(image)) throw bad()
    const bytes = (image.length / 4) * 3 - (image.endsWith('==') ? 2 : image.endsWith('=') ? 1 : 0)
    if (bytes > MAX_IMAGE_BYTES) throw tooLarge()
    return { task: 'sketch', ...(prompt ? { prompt } : {}), imageBase64: image, mimeType: 'image/jpeg', ...lang }
  }
  throw bad()
}

type Draft =
  | { kind: 'spec'; spec: Extract<GenerateResult, { kind: 'spec' }>['spec']; uncertain: string[] }
  | Exclude<GenerateResult, { kind: 'spec' }>
export type Mapped = { ok: true; result: Draft } | { ok: false; errors: string[] }

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const texts = (value: unknown, max: number): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string' && v.trim() !== '').slice(0, max) : []
const withoutNulls = (value: unknown): unknown =>
  Array.isArray(value) ? value.map(withoutNulls)
  : isRecord(value) ? Object.fromEntries(Object.entries(value).filter(([, v]) => v !== null).map(([k, v]) => [k, withoutNulls(v)]))
  : value

// The output schema has one step shape; keep only the number that belongs to the op.
function trimSteps(spec: unknown): unknown {
  if (!isRecord(spec) || !Array.isArray(spec.actions)) return spec
  const trim = (step: unknown) => {
    if (!isRecord(step)) return step
    const { by, value, ...rest } = step
    return step.op === 'add' ? { ...rest, by } : step.op === 'set' ? { ...rest, value } : step
  }
  return { ...spec, actions: spec.actions.map((a) => (isRecord(a) && Array.isArray(a.steps) ? { ...a, steps: a.steps.map(trim) } : a)) }
}

// Models write ids like "vizeNotu" or "uyarıEşiği". Fold them, and every reference, to the id alphabet.
// Valid ids come out unchanged, so an edit's existing ids are safe; collisions fail the duplicate check.
const foldId = (name: string) => name.normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i').toLowerCase()

function foldIds(value: unknown, key = ''): unknown {
  if (Array.isArray(value)) return value.map((v) => foldIds(v))
  if (isRecord(value)) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, foldIds(v, k)]))
  if (typeof value !== 'string') return value
  if (key === 'id' || key === 'of' || key === 'field') return foldId(value)
  return key === 'formula' || key === 'when' ? value.replace(/[\p{L}_][\p{L}\p{M}\p{N}_]*/gu, foldId) : value
}

export function mapOutput(text: string, request: GenerateRequest): Mapped {
  let output: unknown
  try {
    output = withoutNulls(JSON.parse(text))
  } catch {
    return { ok: false, errors: ['Yanıt geçerli ve tamamlanmış bir JSON değil'] }
  }
  if (!isRecord(output)) return { ok: false, errors: ['Yanıt bir JSON nesnesi değil'] }

  if (output.kind === 'clarify') {
    const options = texts(output.options, 3)
    return typeof output.question === 'string' && output.question.trim() && options.length >= 2
      ? { ok: true, result: { kind: 'clarify', question: output.question.trim(), options } }
      : { ok: false, errors: ['clarify için "question" ve en az iki "options" gerekli'] }
  }
  if (output.kind === 'unsupported') {
    return typeof output.message === 'string' && output.message.trim()
      ? { ok: true, result: { kind: 'unsupported', message: output.message.trim() } }
      : { ok: false, errors: ['unsupported için "message" gerekli'] }
  }
  if (output.kind !== 'spec') return { ok: false, errors: ['"kind" spec, clarify veya unsupported olmalı'] }

  const parsed = parseSpec(foldIds(trimSteps(output.spec)))
  if (!parsed.ok) return parsed
  const errors = request.task === 'edit' ? checkEdit(request.spec, parsed.spec) : []
  return errors.length ? { ok: false, errors } : { ok: true, result: { kind: 'spec', spec: parsed.spec, uncertain: texts(output.uncertain, 6) } }
}

export interface Deps {
  apiKey: string
  models: readonly string[]
  signal: AbortSignal
  fetch: typeof fetch
}

interface Content {
  role: 'user' | 'model'
  parts: ({ text: string } | { inlineData: { mimeType: string; data: string } })[]
}

const API = 'https://generativelanguage.googleapis.com/v1beta/models/'
const ATTEMPT_MS = 12_000

/** Tries each model in order; only 404 (model not available), 429 and 5xx move on to the next one. */
async function callGemini(contents: Content[], models: readonly string[], deps: Deps): Promise<{ text: string; model: string }> {
  let status = 0
  for (const [attempt, model] of models.entries()) {
    // A stalled request must not eat the whole deadline: every try but the last is cut short.
    const last = attempt === models.length - 1
    const signal = last ? deps.signal : AbortSignal.any([AbortSignal.timeout(ATTEMPT_MS), ...(deps.signal ? [deps.signal] : [])])
    const request = deps.fetch(`${API}${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      signal,
      headers: { 'content-type': 'application/json', 'x-goog-api-key': deps.apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents,
        generationConfig: {
          responseMimeType: 'application/json',
          responseJsonSchema: RESPONSE_SCHEMA,
          maxOutputTokens: 8192,
          thinkingConfig: { thinkingLevel: 'LOW' },
        },
      }),
    })
    let response: Response
    try {
      response = await request
    } catch (cause) {
      if (last || deps.signal?.aborted) throw cause
      console.error(JSON.stringify({ event: 'gemini_stalled', model }))
      continue
    }
    if (response.ok) {
      const body = await response.json()
      const parts: { text?: string; thought?: boolean }[] = body?.candidates?.[0]?.content?.parts ?? []
      return { text: parts.filter((p) => !p.thought).map((p) => p.text ?? '').join(''), model }
    }
    status = response.status
    const failure = await response.json().catch(() => null)
    const reason = failure?.error?.details?.find?.((d: { reason?: string }) => d?.reason)?.reason ?? failure?.error?.status
    console.error(JSON.stringify({ event: 'gemini_error', model, status, reason }))
    if (reason === 'API_KEY_INVALID') status = 401 // Gemini answers a wrong key with 400
    if (status !== 404 && status !== 429 && status < 500) break
  }
  if (status === 429) throw new GenError('quota', 429)
  if (status === 401 || status === 403 || status === 404) throw new GenError('not_configured', 503)
  throw new GenError('model_failed', 502)
}

export async function generate(request: GenerateRequest, deps: Deps): Promise<GenerateResult> {
  const started = Date.now()
  const parts: Content['parts'] = [{ text: userText(request) }]
  if (request.task === 'sketch') parts.push({ inlineData: { mimeType: request.mimeType, data: request.imageBase64 } })
  const contents: Content[] = [{ role: 'user', parts }]

  const first = await callGemini(contents, deps.models, deps)
  let model = first.model
  let mapped = mapOutput(first.text, request)

  if (!mapped.ok) {
    const second = await callGemini(
      [
        ...contents,
        { role: 'model', parts: [{ text: first.text || '{}' }] },
        { role: 'user', parts: [{ text: `Bu yanıt doğrulamadan geçmedi:\n- ${mapped.errors.slice(0, 10).join('\n- ')}\nHataları düzeltip yanıtın tamamını yeniden ver.` }] },
      ],
      [model, ...deps.models.filter((m) => m !== model)],
      deps,
    )
    model = second.model
    mapped = mapOutput(second.text, request)
    if (!mapped.ok) throw new GenError('invalid_output', 422)
  }

  const { result } = mapped
  return result.kind === 'spec' ? { ...result, model, ms: Date.now() - started } : result
}

/** Reads a request body without ever holding more than `limit` characters. */
export async function readBody(request: Request, limit = MAX_BODY): Promise<string> {
  if (Number(request.headers.get('content-length') ?? 0) > limit) throw tooLarge()
  const reader = request.body?.pipeThrough(new TextDecoderStream()).getReader()
  if (!reader) throw bad()
  let text = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return text
    text += value
    if (text.length > limit) {
      await reader.cancel()
      throw tooLarge()
    }
  }
}
