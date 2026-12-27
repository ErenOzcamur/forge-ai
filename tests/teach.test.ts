import { describe, expect, test } from 'vitest'
import { compile } from '../src/core/formula'
import { parseSpec, type AppSpec } from '../src/core/spec'
import { teachWeights, weightedFormula, type Example } from '../src/core/teach'

const makeSpec = (mid: object = { min: 0, max: 100 }, final: object = { min: 0, max: 100 }): AppSpec => {
  const result = parseSpec({
    schemaVersion: 1,
    title: 'Ders',
    mode: 'records',
    theme: 'paper',
    fields: [
      { id: 'student', type: 'text', label: 'Öğrenci' },
      { id: 'mid', type: 'number', label: 'Vize', ...mid },
      { id: 'final', type: 'number', label: 'Final', ...final },
    ],
  })
  if (!result.ok) throw new Error(result.errors.join())
  return result.spec
}
const spec = makeSpec()
const teach = (rows: [number, number, number][], s = spec) =>
  teachWeights(s, 'mid', 'final', rows.map(([a, b, expected]): Example => ({ a, b, expected })))

describe('teachWeights: unique', () => {
  test('finds 40/60 from the examples in the plan and predicts an unseen row', () => {
    const result = teach([[50, 100, 80], [100, 50, 70], [80, 80, 80]])
    expect(result).toEqual({ kind: 'unique', weights: { a: 40, b: 60 }, formula: 'mid*0.4 + final*0.6' })
    if (result.kind !== 'unique') return
    expect(compile(result.formula).run({ mid: 70, final: 90 })).toBe(82)
  })
  test('compares decimals exactly, including exponent notation', () => {
    expect(teach([[0.1, 0.2, 0.17]])).toMatchObject({ kind: 'unique', weights: { a: 30, b: 70 } })
    expect(teach([[1e-7, 0, 5e-8]])).toMatchObject({ kind: 'unique', weights: { a: 50, b: 50 } })
    expect(teach([[1e21, 0, 5e20]])).toMatchObject({ kind: 'unique', weights: { a: 50, b: 50 } })
    expect(teach([[-10, 10, 5]])).toMatchObject({ kind: 'unique', weights: { a: 25, b: 75 } })
  })
  test('recovers every weight, and its formula compiles to the taught result', () => {
    for (let w = 0; w <= 100; w++) {
      const result = teach([[100, 0, w]])
      expect(result).toMatchObject({ kind: 'unique', weights: { a: w, b: 100 - w } })
      expect(compile(weightedFormula('mid', 'final', w)).run({ mid: 100, final: 0 })).toBe(w)
    }
  })
})

describe('teachWeights: ambiguous', () => {
  test('keeps all 101 candidates for equal inputs and asks 100 / 0', () => {
    const result = teach([[80, 80, 80]])
    expect(result).toMatchObject({ kind: 'ambiguous', question: { a: 100, b: 0 } })
    expect(result.kind === 'ambiguous' && result.candidates).toHaveLength(101)
  })
  test('is ambiguous without examples', () => {
    expect(teach([]).kind).toBe('ambiguous')
  })
  test('asks the widest gap inside the field limits', () => {
    expect(teach([], makeSpec({ min: 0, max: 10 }, { min: 5, max: 100 }))).toMatchObject({ question: { a: 0, b: 100 } })
    expect(teach([], makeSpec({}, {}))).toMatchObject({ question: { a: 100, b: 0 } })
    expect(teach([], makeSpec({ min: 200 }, { min: 200 }))).toMatchObject({ question: { a: 300, b: 200 } })
    expect(teach([], makeSpec({ max: -5 }, { max: -5 }))).toMatchObject({ question: { a: -5, b: -105 } })
  })
  test('has no question when the limits allow only equal inputs', () => {
    expect(teach([], makeSpec({ min: 5, max: 5 }, { min: 5, max: 5 }))).toMatchObject({ question: null })
  })
})

describe('teachWeights: none', () => {
  test('marks both rows when the same input has two results', () => {
    expect(teach([[50, 100, 80], [80, 80, 80], [50, 100, 70]])).toEqual({ kind: 'none', conflicts: [0, 2] })
    expect(teach([[80, 80, 80], [80, 80, 70]])).toEqual({ kind: 'none', conflicts: [0, 1] })
  })
  test('marks rows that need different weights', () => {
    expect(teach([[100, 0, 40], [0, 100, 40]])).toEqual({ kind: 'none', conflicts: [0, 1] })
  })
  test('marks only the impossible row: out of range, fractional weight, or almost exact', () => {
    expect(teach([[50, 100, 80], [50, 100, 120], [100, 50, 70]])).toEqual({ kind: 'none', conflicts: [0, 1] })
    expect(teach([[100, 50, 70], [0, 10, 11]])).toEqual({ kind: 'none', conflicts: [1] })
    expect(teach([[100, 0, 33.5]])).toEqual({ kind: 'none', conflicts: [0] })
    expect(teach([[50, 100, 80.0000000001]])).toEqual({ kind: 'none', conflicts: [0] })
  })
})

describe('teachWeights: input checks', () => {
  test('rejects text, unknown or identical fields and non-finite numbers', () => {
    expect(() => teachWeights(spec, 'student', 'final', [])).toThrow('Sayısal alan yok: student')
    expect(() => teachWeights(spec, 'mid', 'nope', [])).toThrow('Sayısal alan yok: nope')
    expect(() => teachWeights(spec, 'mid', 'mid', [])).toThrow('farklı')
    expect(() => teach([[NaN, 1, 1]])).toThrow('sayı')
  })
})
