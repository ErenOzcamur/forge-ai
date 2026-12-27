import { expect, test } from 'vitest'
import { evaluateRecord, runAction, summarize, type RecordData } from '../src/core/engine'
import { compile } from '../src/core/formula'
import { parseSpec } from '../src/core/spec'
import { TEMPLATES } from '../src/data/templates'

test('catalog has unique ASCII ids and covers all categories, modes and themes', () => {
  expect(TEMPLATES.length).toBeGreaterThanOrEqual(8)
  expect(TEMPLATES.length).toBeLessThanOrEqual(10)
  expect(new Set(TEMPLATES.map(t => t.id)).size).toBe(TEMPLATES.length)
  expect(new Set(TEMPLATES.map(t => t.category))).toEqual(new Set(['Okul', 'Para', 'Spor', 'İş', 'Günlük']))
  expect(new Set(TEMPLATES.map(t => t.spec.mode)).size).toBe(2)
  expect(new Set(TEMPLATES.map(t => t.spec.theme)).size).toBe(2)
})

test.each(TEMPLATES)('$id parses and evaluates at minimum and typical inputs', ({ id, spec }) => {
  expect(id).toMatch(/^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/)
  expect(parseSpec(spec)).toEqual({ ok: true, spec })
  for (const input of [0, 12]) {
    const data = Object.fromEntries(spec.fields.map(f => [f.id, f.type === 'text' ? 'Test' : Math.max(f.min ?? 0, input)]))
    const { values, status } = evaluateRecord(spec, data)
    for (const c of spec.computed) expect(Number.isFinite(values[c.id])).toBe(true)
    for (const rule of spec.rules) expect(typeof compile(rule.when).run(values)).toBe('boolean')
    if (spec.rules.length) expect(status).not.toBeNull()
    for (const summary of summarize(spec, [data])) expect(summary.count).toBe(1)
  }
})

test.each(TEMPLATES.filter(t => t.spec.mode === 'score'))('$id can count, correct and reset', ({ spec }) => {
  const zero = Object.fromEntries(spec.fields.map(f => [f.id, 0]))
  const increased = spec.actions.reduce<RecordData>((data, action) =>
    action.steps.some(s => s.op === 'add' && s.by > 0) ? runAction(spec, action.id, data) : data, zero)
  for (const field of spec.fields) expect(increased[field.id]).toBeGreaterThan(0)
  for (const action of spec.actions) {
    if (action.confirm) expect(runAction(spec, action.id, increased)).toEqual(zero)
    else expect(runAction(spec, action.id, increased)).not.toEqual(increased)
  }
  expect(spec.actions.some(a => a.confirm)).toBe(true)
})
