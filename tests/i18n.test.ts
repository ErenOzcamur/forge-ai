import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { parseRequest } from '../supabase/functions/forge-generate/core'
import { userText } from '../supabase/functions/forge-generate/prompt'

const open = (saved: string | null) => {
  vi.resetModules()
  vi.stubGlobal('document', {})
  vi.stubGlobal('localStorage', { getItem: () => saved })
}
afterEach(() => vi.unstubAllGlobals())

describe('language', () => {
  test.each([[null, 'en'], ['en', 'en'], ['de', 'en'], ['tr', 'tr']])('saved choice %s opens in %s', async (saved, expected) => {
    open(saved)
    expect((await import('../src/core/i18n')).lang).toBe(expected)
  })
})

describe('English', () => {
  beforeEach(() => open(null))

  test.each([['1,500', 1500], ['1,234,567.5', 1234567.5], ['12.5', 12.5], ['1.500', 1.5], ['12,5', 12.5], ['-2,000', -2000], ['0,500', 0.5]])('reads %s as %d', async (raw, value) => {
    const { parseField } = await import('../src/core/engine')
    expect(parseField({ id: 'n', type: 'number', label: 'N', required: true, hidden: false }, raw)).toEqual({ value })
  })

  test('every template is valid and has the same structure in both languages', async () => {
    const { parseSpec } = await import('../src/core/spec')
    const english = (await import('../src/data/templates')).TEMPLATES
    open('tr')
    const turkish = (await import('../src/data/templates')).TEMPLATES
    const shape = (list: typeof english) => list.map(({ id, spec }) => [id, spec.fields.map((f) => f.id), spec.computed.map((c) => c.formula), spec.rules.map((r) => r.when)])
    expect(shape(english)).toEqual(shape(turkish))
    for (const { spec } of english) {
      expect(parseSpec(spec)).toMatchObject({ ok: true })
      expect(JSON.stringify(spec)).not.toMatch(/[çğıöşüÇĞİÖŞÜ]/)
    }
  })

  test('plurals follow the number', async () => {
    const { count } = await import('../src/core/i18n')
    expect([0, 1, 2].map((n) => count(n, 'kayıt', 'record'))).toEqual(['0 records', '1 record', '2 records'])
  })
})

test('the model is told the language only when it is English', () => {
  expect(parseRequest({ task: 'create', prompt: 'x', lang: 'en' })).toEqual({ task: 'create', prompt: 'x', lang: 'en' })
  expect(parseRequest({ task: 'create', prompt: 'x', lang: 'fr' })).toEqual({ task: 'create', prompt: 'x' })
  expect(JSON.parse(userText({ task: 'create', prompt: 'x', lang: 'en' }))).toMatchObject({ dil: 'en' })
  expect(JSON.parse(userText({ task: 'create', prompt: 'x' }))).not.toHaveProperty('dil')
})
