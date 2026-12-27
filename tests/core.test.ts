import { describe, expect, test } from 'vitest'
import { compile, FormulaError } from '../src/core/formula'
import { parseSpec, checkEdit } from '../src/core/spec'
import { evaluateRecord, summarize, parseRecord, runAction, findMinimum } from '../src/core/engine'
import { diffSpecs } from '../src/core/diff'

const grades = {
  schemaVersion: 1,
  title: 'Ders Takibi',
  mode: 'records',
  theme: 'paper',
  fields: [
    { id: 'student', type: 'text', label: 'Öğrenci kodu', required: true },
    { id: 'mid', type: 'number', label: 'Vize', required: true, min: 0, max: 100 },
    { id: 'final', type: 'number', label: 'Final', required: true, min: 0, max: 100 },
  ],
  computed: [{ id: 'grade', label: 'Başarı notu', formula: 'mid*0.4 + final*0.6' }],
  rules: [
    { when: 'grade < 60', label: 'Kaldı', tone: 'bad' },
    { when: 'grade >= 60', label: 'Geçti', tone: 'good' },
  ],
  summaries: [{ id: 'avg', agg: 'avg', of: 'grade', label: 'Sınıf ortalaması' }],
  actions: [],
}
const records = [
  { id: 'a', data: { student: 'A01', mid: 60, final: 60 } },
  { id: 'b', data: { student: 'B02', mid: 80, final: 70 } },
]
const at65 = {
  ...grades,
  rules: [
    { when: 'grade < 65', label: 'Kaldı', tone: 'bad' },
    { when: 'grade >= 65', label: 'Geçti', tone: 'good' },
  ],
}

describe('formula', () => {
  test('respects precedence, parentheses, unary minus and functions', () => {
    expect(compile('2+3*4').run({})).toBe(14)
    expect(compile('-(2+3)*4').run({})).toBe(-20)
    expect(compile('max(a, 10) + round(2.6)').run({ a: 4 })).toBe(13)
  })
  test('returns null for missing input and division by zero', () => {
    expect(compile('a+1').run({})).toBeNull()
    expect(compile('1/0').run({})).toBeNull()
  })
  test('does not let float error flip a threshold', () => {
    expect(compile('(a*0.1+b*0.2) >= 0.3').run({ a: 1, b: 1 })).toBe(true)
  })
  test.each(['alert(1)', 'a.b', 'a;b', '"x"', 'constructor[0]', '', '1+', '('.repeat(500)])(
    'rejects %s',
    (source) => expect(() => compile(source)).toThrow(FormulaError),
  )
  test('reports the identifiers it reads', () => {
    expect(compile('mid*0.4 + final').refs).toEqual(['mid', 'final'])
  })
})

describe('spec validation', () => {
  test('accepts the grade tracker', () => {
    expect(parseSpec(grades).ok).toBe(true)
  })
  test.each([
    ['unknown property', { ...grades, script: 'x' }],
    ['duplicate id', { ...grades, computed: [{ id: 'mid', label: 'x', formula: '1' }] }],
    ['unknown reference', { ...grades, computed: [{ id: 'g', label: 'g', formula: 'nope+1' }] }],
    ['forward reference', { ...grades, computed: [{ id: 'g', label: 'g', formula: 'g+1' }] }],
    ['text in formula', { ...grades, computed: [{ id: 'g', label: 'g', formula: 'student+1' }] }],
    ['reserved id', { ...grades, fields: [{ id: 'constructor', type: 'text', label: 'x' }] }],
    ['dangling action field', { ...grades, actions: [{ id: 'x', label: 'x', steps: [{ op: 'add', field: 'zz', by: 1 }] }] }],
  ])('rejects %s', (_name, input) => {
    expect(parseSpec(input).ok).toBe(false)
  })
  test('edit must keep every existing field id and type', () => {
    const before = parseSpec(grades)
    const dropped = parseSpec({ ...grades, fields: grades.fields.filter((f) => f.id !== 'student') })
    if (!before.ok || !dropped.ok) throw new Error('fixture')
    expect(checkEdit(before.spec, dropped.spec)).toHaveLength(1)
    expect(checkEdit(before.spec, before.spec)).toEqual([])
  })
})

describe('engine', () => {
  const parsed = parseSpec(grades)
  if (!parsed.ok) throw new Error(parsed.errors.join())
  const spec = parsed.spec

  test('computes grades 60 and 74 with average 67', () => {
    expect(records.map((r) => evaluateRecord(spec, r.data).values.grade)).toEqual([60, 74])
    expect(summarize(spec, records.map((r) => r.data))[0]).toMatchObject({ value: 67, count: 2 })
  })
  test('average of no rows is null, count is zero', () => {
    expect(summarize(spec, [])[0]).toMatchObject({ value: null, count: 0 })
  })
  test('parses comma decimals and keeps zero', () => {
    const result = parseRecord(spec, { student: 'C', mid: '65,5', final: '0' })
    expect(result).toEqual({ ok: true, data: { student: 'C', mid: 65.5, final: 0 } })
  })
  test.each([['-1'], ['101'], ['abc'], ['']])('rejects mid=%s', (mid) => {
    expect(parseRecord(spec, { student: 'C', mid, final: '10' }).ok).toBe(false)
  })
  test('actions clamp to field limits and leave the input untouched', () => {
    const score = parseSpec({
      ...grades, mode: 'score', computed: [], rules: [], summaries: [],
      fields: [{ id: 'home', type: 'number', label: 'Martılar', min: 0, max: 999 }],
      actions: [{ id: 'minus', label: '-1', steps: [{ op: 'add', field: 'home', by: -1 }] }],
    })
    if (!score.ok) throw new Error(score.errors.join())
    const data = { home: 0 }
    expect(runAction(score.spec, 'minus', data)).toEqual({ home: 0 })
    expect(data).toEqual({ home: 0 })
  })
})

describe('diff', () => {
  test('raising the threshold to 65 flips exactly one of two rows', () => {
    const a = parseSpec(grades)
    const b = parseSpec(at65)
    if (!a.ok || !b.ok) throw new Error('fixture')
    const diff = diffSpecs(a.spec, b.spec, records)
    expect(diff.kept).toBe(2)
    expect(diff.changedRows).toEqual([{ id: 'a', before: 'Geçti', after: 'Kaldı' }])
    expect(diff.lines.join('\n')).toContain('Kural Kaldı: grade < 60 → grade < 65')
  })
})

describe('params and goal seek', () => {
  const parsed = parseSpec({
    ...grades,
    params: [{ id: 'esik', label: 'Geçme sınırı', value: 60, min: 0, max: 100 }],
    rules: [
      { when: 'grade < esik', label: 'Kaldı', tone: 'bad' },
      { when: 'grade >= esik', label: 'Geçti', tone: 'good' },
    ],
  })
  if (!parsed.ok) throw new Error(parsed.errors.join())
  const spec = parsed.spec
  const raised = { ...spec, params: spec.params.map((p) => ({ ...p, value: 65 })) }

  test('moving a setting flips rows and shows in the diff', () => {
    const diff = diffSpecs(spec, raised, records)
    expect(diff.changedRows.map((r) => r.id)).toEqual(['a'])
    expect(diff.lines).toEqual(['Ayar Geçme sınırı: 60 → 65'])
  })
  test('finds the lowest final that passes, or null when unreachable', () => {
    expect(findMinimum(spec, { mid: 45 }, 'final', 'grade >= esik')).toBe(70)
    expect(findMinimum(raised, { mid: 45 }, 'final', 'grade >= esik')).toBe(79)
    expect(findMinimum(spec, { mid: 0 }, 'final', 'grade >= 70')).toBeNull()
  })
})
