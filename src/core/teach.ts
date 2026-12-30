// Teach by Example: finds the integer percentage weights that fit the user's own rows. No model.
import { t } from './i18n'
import type { AppSpec, Field } from './spec'

export interface Example {
  a: number
  b: number
  expected: number
}
/** Integer percentages; a + b = 100. */
export interface Weights {
  a: number
  b: number
}
export type TeachResult =
  | { kind: 'unique'; weights: Weights; formula: string }
  /** `question` is the input whose result separates the candidates; null if field limits allow none. */
  | { kind: 'ambiguous'; candidates: Weights[]; question: { a: number; b: number } | null }
  /** `conflicts` holds indexes into the examples. */
  | { kind: 'none'; conflicts: number[] }

const PERCENTAGES = Array.from({ length: 101 }, (_, w) => w)
const DEFAULT_SPAN = 100

/** The shortest decimal form of each number, as integers on one shared scale. */
function toScaledIntegers(numbers: number[]): bigint[] {
  const parts = numbers.map((n) => {
    if (!Number.isFinite(n)) throw new Error(t('Örnekler geçerli bir sayı olmalı', 'Examples must be valid numbers'))
    const [mantissa = '', exponent = '0'] = String(n).split('e')
    const [whole = '', fraction = ''] = mantissa.split('.')
    return { digits: BigInt(whole + fraction), power: Number(exponent) - fraction.length }
  })
  const lowest = Math.min(...parts.map((p) => p.power))
  return parts.map((p) => p.digits * 10n ** BigInt(p.power - lowest))
}

function fittingPercentages({ a, b, expected }: Example): number[] {
  const [x, y, z] = toScaledIntegers([a, b, expected]) as [bigint, bigint, bigint]
  return PERCENTAGES.filter((w) => BigInt(w) * x + BigInt(100 - w) * y === 100n * z)
}

function findConflicts(examples: readonly Example[], fits: number[][]): number[] {
  const disagree = (i: number, j: number) => {
    const [p, q] = [examples[i]!, examples[j]!]
    if (p.a === q.a && p.b === q.b) return p.expected !== q.expected
    return fits[j]!.length > 0 && !fits[i]!.some((w) => fits[j]!.includes(w))
  }
  const rows = examples.map((_, i) => i)
  return rows.filter((i) => fits[i]!.length === 0 || rows.some((j) => disagree(i, j)))
}

function limits(f: Field): { min: number; max: number } {
  const min = f.min ?? (f.max === undefined || f.max > 0 ? 0 : f.max - DEFAULT_SPAN)
  const max = f.max ?? (min < DEFAULT_SPAN ? DEFAULT_SPAN : min + DEFAULT_SPAN)
  return { min, max }
}

/** Each percent moves the result by (a - b) / 100, so the widest gap separates candidates best. */
function widestQuestion(fieldA: Field, fieldB: Field): { a: number; b: number } | null {
  const [a, b] = [limits(fieldA), limits(fieldB)]
  const high = { a: a.max, b: b.min }
  const low = { a: a.min, b: b.max }
  const best = Math.abs(high.a - high.b) >= Math.abs(low.a - low.b) ? high : low
  return best.a === best.b ? null : best
}

export const weightedFormula = (fieldA: string, fieldB: string, percentA: number): string =>
  `${fieldA}*${percentA / 100} + ${fieldB}*${(100 - percentA) / 100}`

export function teachWeights(
  spec: AppSpec,
  fieldA: string,
  fieldB: string,
  examples: readonly Example[],
): TeachResult {
  const numericField = (id: string): Field => {
    const f = spec.fields.find((x) => x.id === id && x.type === 'number')
    if (!f) throw new Error(t(`Sayısal alan yok: ${id}`, `No number field: ${id}`))
    return f
  }
  const [a, b] = [numericField(fieldA), numericField(fieldB)]
  if (fieldA === fieldB) throw new Error(t('İki farklı alan seçilmeli', 'Choose two different fields'))

  const fits = examples.map(fittingPercentages)
  const candidates = PERCENTAGES.filter((w) => fits.every((fit) => fit.includes(w)))
  if (candidates.length === 0) return { kind: 'none', conflicts: findConflicts(examples, fits) }
  if (candidates.length > 1) {
    return {
      kind: 'ambiguous',
      candidates: candidates.map((w) => ({ a: w, b: 100 - w })),
      question: widestQuestion(a, b),
    }
  }
  const percentA = candidates[0]!
  return {
    kind: 'unique',
    weights: { a: percentA, b: 100 - percentA },
    formula: weightedFormula(fieldA, fieldB, percentA),
  }
}
