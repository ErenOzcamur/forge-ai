import { describe, expect, test } from 'vitest'
import { compile, FormulaError } from '../src/core/formula'
import { parseSpec, checkEdit, restoreSpec } from '../src/core/spec'
import { evaluateRecord, summarize, parseRecord, runAction, findMinimum, withCounterKeys, counterStep } from '../src/core/engine'
import { diffSpecs, lostResults } from '../src/core/diff'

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
  test('a scoreboard without buttons gets one −1 and one +1 key per visible counter; its own buttons are kept', () => {
    const bare = parseSpec({
      ...grades, mode: 'score', computed: [], rules: [], summaries: [], actions: [],
      fields: [{ id: 'home', type: 'number', label: 'Ev', min: 0 }, { id: 'away', type: 'number', label: 'Konuk', min: 0, hidden: true }],
    })
    if (!bare.ok) throw new Error(bare.errors.join())
    const keyed = withCounterKeys(bare.spec)
    expect(keyed.actions.map((a) => [a.label, counterStep(a)?.field, counterStep(a)?.by])).toEqual([['Ev −1', 'home', -1], ['Ev +1', 'home', 1]])
    expect(runAction(keyed, 'home__inc', {})).toEqual({ home: 1 })
    expect(withCounterKeys(keyed)).toBe(keyed)
    const records = parseSpec(grades)
    if (!records.ok) throw new Error('fixture')
    expect(withCounterKeys(records.spec)).toBe(records.spec)
    expect(counterStep({ id: 'reset', label: 'Sıfırla', confirm: true, steps: [{ op: 'set', field: 'home', value: 0 }] })).toBeNull()
  })
})

describe('diff', () => {
  test('raising the threshold to 65 flips exactly one of two rows', () => {
    const a = parseSpec(grades)
    const b = parseSpec(at65)
    if (!a.ok || !b.ok) throw new Error('fixture')
    const diff = diffSpecs(a.spec, b.spec, records)
    expect(diff.kept).toBe(2)
    expect(diff.changedRows).toEqual([{ id: 'a', before: 'Geçti', after: 'Kaldı', values: [] }])
    expect(diff.lines.join('\n')).toContain('Kural Kaldı: Başarı notu < 60 → Başarı notu < 65')
  })
})

describe('lost results', () => {
  test('counts records whose calculation worked before the edit and no longer does', () => {
    const a = parseSpec(grades)
    if (!a.ok) throw new Error('fixture')
    const broken = { ...a.spec, computed: a.spec.computed.map((c) => ({ ...c, formula: 'mid / 0' })) }
    expect(lostResults(a.spec, broken, records)).toBe(2)
    expect(lostResults(a.spec, a.spec, records)).toBe(0)
    expect(lostResults(a.spec, a.spec, [{ id: 'empty', data: {} }])).toBe(0)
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
    expect(findMinimum(spec, { mid: 45 }, 'final', 'Geçti')).toBe(70)
    expect(findMinimum(raised, { mid: 45 }, 'final', 'Geçti')).toBe(79)
    expect(findMinimum(raised, { mid: 0 }, 'final', 'Geçti')).toBeNull()
  })
})

describe('review regressions', () => {
  const must = (input: unknown) => {
    const parsed = parseSpec(input)
    if (!parsed.ok) throw new Error(parsed.errors.join())
    return parsed.spec
  }
  const one = (extra: object, field: object = {}) =>
    must({ ...grades, computed: [], rules: [], summaries: [], fields: [{ id: 'x', type: 'number', label: 'X', ...field }], ...extra })

  test('goal search ends on unsafe bounds', () => {
    const spec = one({ rules: [{ when: 'x < 0', label: 'G', tone: 'good' }] }, { min: 1e16 })
    expect(findMinimum(spec, {}, 'x', 'G')).toBeNull()
  })
  test('goal search respects rule order', () => {
    const spec = one({ rules: [{ when: 'x < 70', label: 'Kötü', tone: 'bad' }, { when: 'x >= 60', label: 'İyi', tone: 'good' }] })
    expect(findMinimum(spec, {}, 'x', 'İyi')).toBe(70)
  })
  test('a hidden required field does not block new rows', () => {
    const spec = one({}, { required: true, hidden: true })
    expect(parseRecord(spec, {})).toEqual({ ok: true, data: {} })
  })
  test('restoring an older spec keeps newer fields, hidden', () => {
    const old = must(grades)
    const current = must({ ...grades, fields: [...grades.fields, { id: 'note', type: 'text', label: 'Not', required: true }] })
    const restored = restoreSpec(current, old)
    expect(checkEdit(current, restored)).toEqual([])
    expect(restored.fields.at(-1)).toMatchObject({ id: 'note', hidden: true, required: false })
  })
  test('a rule can read a yes/no computed field', () => {
    const spec = one({ computed: [{ id: 'ok', label: 'Ok', formula: 'x >= 60' }], rules: [{ when: 'ok', label: 'Geçti', tone: 'good' }] })
    expect(evaluateRecord(spec, { x: 70 }).status?.label).toBe('Geçti')
  })
  test('rule order and tone changes show up in the diff', () => {
    const a = one({ rules: [{ when: 'x >= 90', label: 'A', tone: 'good' }, { when: 'x >= 60', label: 'B', tone: 'warn' }] })
    const b = { ...a, rules: [...a.rules].reverse() }
    expect(diffSpecs(a, b, []).lines.length).toBeGreaterThan(0)
    expect(diffSpecs(a, { ...a, rules: a.rules.map((r) => ({ ...r, tone: 'bad' as const })) }, []).lines.length).toBeGreaterThan(0)
  })
  test('refuses numbers that would be stored as null', () => {
    expect(parseRecord(one({}), { x: '9'.repeat(310) }).ok).toBe(false)
  })
})
