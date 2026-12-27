import { describe, expect, test } from 'vitest'
import { diffSpecs, lostResults } from '../src/core/diff'
import { parseField } from '../src/core/engine'
import { parseSpec, type AppSpec } from '../src/core/spec'

const must = (input: unknown): AppSpec => {
  const parsed = parseSpec(input)
  if (!parsed.ok) throw new Error(parsed.errors.join())
  return parsed.spec
}
const spec = must({
  schemaVersion: 1, title: 'Notlar', mode: 'records', theme: 'paper',
  fields: [{ id: 'vize', type: 'number', label: 'Vize' }, { id: 'final', type: 'number', label: 'Final' }],
  params: [{ id: 'agirlik', label: 'Vize ağırlığı', value: 40, min: 0, max: 100 }],
  computed: [{ id: 'notu', label: 'Ders notu', formula: '(vize * agirlik + final * (100 - agirlik)) / 100' }],
  rules: [{ when: 'notu >= 60', label: 'Geçti', tone: 'good' }],
  summaries: [], actions: [],
})
const rows = [{ id: 'a', data: { vize: 70, final: 80 } }]

describe('edit preview', () => {
  test('a result that moves without changing status is listed', () => {
    const heavier = { ...spec, params: spec.params.map((p) => ({ ...p, value: 50 })) }
    expect(diffSpecs(spec, heavier, rows).changedRows).toEqual([
      { id: 'a', before: 'Geçti', after: 'Geçti', values: [{ label: 'Ders notu', from: 76, to: 75 }] },
    ])
  })
  test('a new calculation a record cannot fill yet is not a lost result', () => {
    const next = { ...spec, computed: [...spec.computed, { id: 'ek', label: 'Ek', formula: 'odev + 1' }] }
    expect(lostResults(spec, next, rows)).toBe(0)
  })
  test('formulas are described with field names, not ids', () => {
    const next = { ...spec, rules: [{ when: 'notu >= 70', label: 'Geçti', tone: 'good' as const }] }
    expect(diffSpecs(spec, next, []).lines).toEqual(['Kural Geçti: Ders notu ≥ 60 → Ders notu ≥ 70'])
  })
})

describe('Turkish number input', () => {
  const field = spec.fields[0]!
  test.each([['1.500', 1500], ['1.500,50', 1500.5], ['1.250.000', 1250000], ['12.5', 12.5], ['0.500', 0.5], ['12,5', 12.5]])('%s is %d', (raw, value) => {
    expect(parseField(field, raw)).toEqual({ value })
  })
})

describe('second review', () => {
  const two = must({ ...spec, fields: [{ id: 'vize', type: 'number', label: 'Not' }, { id: 'final', type: 'number', label: 'Not' }], rules: [], computed: [{ id: 'notu', label: 'Sonuç', formula: 'vize' }] })
  test('a formula change is listed even when both formulas read the same', () => {
    const next = { ...two, computed: [{ id: 'notu', label: 'Sonuç', formula: 'final' }] }
    expect(diffSpecs(two, next, []).lines).toHaveLength(1)
  })
  test('a result that turns blank is counted as a change', () => {
    const broken = { ...two, computed: [{ id: 'notu', label: 'Sonuç', formula: 'vize / 0' }] }
    expect(diffSpecs(two, broken, rows).changedRows[0]!.values).toEqual([{ label: 'Sonuç', from: 70, to: null }])
  })
})
