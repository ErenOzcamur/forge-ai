import { describe, expect, test, vi } from 'vitest'
import { FunctionsFetchError, FunctionsHttpError, type SupabaseClient } from '@supabase/supabase-js'
import { generate, mapOutput, parseRequest, readBody, GenError, MAX_IMAGE_BYTES } from '../supabase/functions/forge-generate/core'
import { AiError, checkResult, createGenerate, toAiError } from '../src/data/ai'
import { createSupabaseRepo, toRepoError, toTool } from '../src/data/supabase-repo'
import { ConflictError } from '../src/data/repo'

const counter = {
  schemaVersion: 1,
  title: 'Sayaç',
  mode: 'score',
  theme: 'paper',
  fields: [{ id: 'n', type: 'number', label: 'Sayı', min: 0 }],
  actions: [{ id: 'inc', label: '+1', steps: [{ op: 'add', field: 'n', by: 1 }] }],
}
const parsed = mapOutput(JSON.stringify({ kind: 'spec', spec: counter }), { task: 'create', prompt: 'x' })
if (!parsed.ok || parsed.result.kind !== 'spec') throw new Error('fixture')
const spec = parsed.result.spec

const gemini = (output: unknown) =>
  new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(output) }] } }] }))
const deps = (...responses: Response[]) => {
  const fetch = vi.fn(async (_url: unknown, _init?: unknown) => responses.shift()!)
  return { apiKey: 'k', models: ['primary', 'fallback'], signal: new AbortController().signal, fetch }
}
// base64 of a JPEG header padded with zeros; `bytes` is a multiple of 3
const jpeg = (bytes: number) => '/9j/' + 'A'.repeat((bytes / 3 - 1) * 4)
const code = (run: () => unknown) => {
  try {
    run()
    return 'ok'
  } catch (error) {
    return (error as GenError).code
  }
}

describe('request validation', () => {
  test('accepts the three tasks', () => {
    expect(parseRequest({ task: 'create', prompt: ' sayaç ' })).toEqual({ task: 'create', prompt: 'sayaç' })
    expect(parseRequest({ task: 'edit', prompt: 'koyu', spec: counter }).task).toBe('edit')
    expect(parseRequest({ task: 'sketch', imageBase64: jpeg(30), mimeType: 'image/jpeg' }).task).toBe('sketch')
  })
  test.each([
    ['not an object', null, 'invalid_request'],
    ['unknown task', { task: 'delete', prompt: 'x' }, 'invalid_request'],
    ['empty prompt', { task: 'create', prompt: '  ' }, 'invalid_request'],
    ['long prompt', { task: 'create', prompt: 'a'.repeat(1201) }, 'too_large'],
    ['bad spec', { task: 'edit', prompt: 'x', spec: {} }, 'invalid_request'],
    ['png', { task: 'sketch', imageBase64: 'iVBORw0KGgo=', mimeType: 'image/jpeg' }, 'invalid_request'],
    ['big image', { task: 'sketch', imageBase64: jpeg(MAX_IMAGE_BYTES + 3), mimeType: 'image/jpeg' }, 'too_large'],
  ])('rejects %s', (_name, input, expected) => {
    expect(code(() => parseRequest(input))).toBe(expected)
  })
  test('stops reading an oversized body', async () => {
    const request = new Request('http://x', { method: 'POST', body: 'a'.repeat(20) })
    await expect(readBody(request, 10)).rejects.toMatchObject({ code: 'too_large' })
  })
})

describe('model output mapping', () => {
  const create = { task: 'create', prompt: 'x' } as const
  test('drops nulls and the number that does not belong to a step', () => {
    const noisy = {
      ...counter,
      fields: [{ ...counter.fields[0], max: null }],
      actions: [{ id: 'inc', label: '+1', steps: [{ op: 'add', field: 'n', by: 1, value: 0 }] }],
    }
    expect(mapOutput(JSON.stringify({ kind: 'spec', spec: noisy }), create).ok).toBe(true)
  })
  test('folds camelCase and Turkish ids together with their references', () => {
    const loose = {
      ...counter,
      mode: 'records',
      actions: [],
      fields: [{ id: 'vizeNotu', type: 'number', label: 'Vize Notu' }],
      computed: [{ id: 'sonuç', label: 'Sonuç', formula: 'round(vizeNotu * 2)' }],
      summaries: [{ id: 'İlkOrt', agg: 'avg', of: 'sonuç', label: 'Ortalama' }],
    }
    const mapped = mapOutput(JSON.stringify({ kind: 'spec', spec: loose }), create)
    expect(mapped).toMatchObject({
      ok: true,
      result: { spec: { fields: [{ id: 'vizenotu', label: 'Vize Notu' }], computed: [{ formula: 'round(vizenotu * 2)' }], summaries: [{ id: 'ilkort', of: 'sonuc' }] } },
    })
  })
  test.each(['{"kind":"spec"', '[]', '{"kind":"spec","spec":{}}', '{"kind":"clarify","question":"?","options":["a"]}'])(
    'rejects %s',
    (text) => expect(mapOutput(text, create).ok).toBe(false),
  )
  test('rejects an edit that drops a field', () => {
    const next = { ...counter, fields: [{ id: 'm', type: 'number', label: 'M' }], actions: [] }
    expect(mapOutput(JSON.stringify({ kind: 'spec', spec: next }), { task: 'edit', prompt: 'x', spec }).ok).toBe(false)
  })
})

describe('gemini call', () => {
  const request = { task: 'create', prompt: 'sayaç' } as const
  const good = { kind: 'spec', spec: counter }

  test('falls back on 429', async () => {
    const d = deps(new Response('', { status: 429 }), gemini(good))
    await expect(generate(request, d)).resolves.toMatchObject({ kind: 'spec', model: 'fallback' })
    expect(String(d.fetch.mock.calls[1]![0])).toContain('fallback')
  })
  test('retries when the first attempt stalls', async () => {
    const d = deps(gemini(good))
    d.fetch.mockRejectedValueOnce(new DOMException('stalled', 'TimeoutError'))
    await expect(generate(request, d)).resolves.toMatchObject({ kind: 'spec', model: 'fallback' })
  })
  test('falls back when the first model does not exist', async () => {
    const d = deps(new Response('', { status: 404 }), gemini(good))
    await expect(generate(request, d)).resolves.toMatchObject({ model: 'fallback' })
  })
  test('repairs once', async () => {
    const d = deps(gemini({ kind: 'spec', spec: {} }), gemini(good))
    await expect(generate(request, d)).resolves.toMatchObject({ kind: 'spec', model: 'primary' })
    expect(d.fetch).toHaveBeenCalledTimes(2)
  })
  test.each([
    ['second invalid answer', [gemini({}), gemini({})], 'invalid_output'],
    ['quota on both', [new Response('', { status: 429 }), new Response('', { status: 429 })], 'quota'],
    ['bad key', [new Response('', { status: 403 })], 'not_configured'],
    ['invalid key', [new Response('{"error":{"status":"INVALID_ARGUMENT","details":[{"reason":"API_KEY_INVALID"}]}}', { status: 400 })], 'not_configured'],
    ['bad request', [new Response('', { status: 400 })], 'model_failed'],
  ])('fails on %s', async (_name, responses, expected) => {
    await expect(generate(request, deps(...responses))).rejects.toMatchObject({ code: expected })
  })
})

describe('client errors', () => {
  test.each([
    [new FunctionsHttpError(new Response('{"error":"rate_limited"}', { status: 429 })), 'rate_limited'],
    [new FunctionsHttpError(new Response('{"error":"quota"}', { status: 429 })), 'quota'],
    [new FunctionsHttpError(new Response('nope', { status: 404 })), 'not_configured'],
    [new FunctionsFetchError(new Error('offline')), 'network'],
    [new Error('?'), 'internal'],
  ])('maps %s', async (error, expected) => {
    expect((await toAiError(error)).code).toBe(expected)
  })
  test('does not trust a spec from the server', () => {
    expect(() => checkResult({ kind: 'spec', spec: {} }, { task: 'create', prompt: 'x' })).toThrow(AiError)
  })
  test('refuses to call without a session', async () => {
    const client = { auth: { getSession: async () => ({ data: { session: null }, error: null }) } } as unknown as SupabaseClient
    await expect(createGenerate(client)({ task: 'create', prompt: 'x' })).rejects.toMatchObject({ code: 'unauthenticated' })
  })
})

describe('supabase repo', () => {
  test('maps database errors', () => {
    expect(toRepoError({ code: 'PT409' })).toBeInstanceOf(ConflictError)
    expect(toRepoError({ code: 'P0002' }).message).toBe('Araç bulunamadı')
    expect(toRepoError({ code: '', message: 'TypeError: Failed to fetch' }).message).toContain('İnternet')
    expect(toRepoError({ code: 'XX000' }).message).toContain('XX000')
  })
  const row = { id: 'a', active_revision: 2, updated_at: 't', active: { spec: counter }, records: [{ count: 3 }] }
  test('maps a row and re-validates its spec', () => {
    expect(toTool(row)).toMatchObject({ revision: 2, recordCount: 3 })
    expect(() => toTool({ ...row, active: { spec: {} } })).toThrow('geçersiz')
  })
  test('a stale revision is a conflict before any write', async () => {
    const rpc = vi.fn()
    const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: row, error: null }) }
    const client = { from: () => query, rpc } as unknown as SupabaseClient
    await expect(createSupabaseRepo(client).commitVersion('a', 1, spec, 'manual')).rejects.toBeInstanceOf(ConflictError)
    expect(rpc).not.toHaveBeenCalled()
  })
})
