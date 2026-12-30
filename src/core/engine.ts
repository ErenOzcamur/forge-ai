// Pure runtime: same spec + same records = same result, with no network and no model.
import { compile, type Value } from './formula'
import type { AppSpec, Field } from './spec'
import { lang, t } from './i18n'

export type RecordData = Readonly<Record<string, string | number>>
export interface Row {
  id: string
  data: RecordData
}

export function evaluateRecord(spec: AppSpec, data: RecordData) {
  const values: Record<string, unknown> = { ...data }
  for (const p of spec.params) values[p.id] = p.value
  for (const c of spec.computed) values[c.id] = compile(c.formula).run(values)
  const status = spec.rules.find((rule) => compile(rule.when).run(values) === true) ?? null
  return { values: values as Record<string, Value | string>, status }
}

const AGGREGATES = {
  avg: (n: number[]) => (n.length ? n.reduce((a, b) => a + b, 0) / n.length : null),
  sum: (n: number[]) => n.reduce((a, b) => a + b, 0),
  count: (n: number[]) => n.length,
  min: (n: number[]) => (n.length ? Math.min(...n) : null),
  max: (n: number[]) => (n.length ? Math.max(...n) : null),
}

export function summarize(spec: AppSpec, rows: readonly RecordData[]) {
  const evaluated = rows.map((row) => evaluateRecord(spec, row).values)
  return spec.summaries.map((s) => {
    const numbers = evaluated.map((v) => v[s.of]).filter((v): v is number => typeof v === 'number')
    return { ...s, value: AGGREGATES[s.agg](numbers), count: numbers.length }
  })
}

const MAX_TEXT = 100

export function parseField(f: Field, raw: string): { value?: string | number; error?: string } {
  const text = raw.trim()
  if (!text) return f.required ? { error: t(`${f.label} boş bırakılamaz`, `${f.label} is required`) } : {}
  if (f.type === 'text') {
    return text.length > MAX_TEXT ? { error: t(`${f.label} en fazla ${MAX_TEXT} karakter`, `${f.label} can have at most ${MAX_TEXT} characters`) } : { value: text }
  }
  // Turkish writes thousands with dots: 1.500 is fifteen hundred, while 12.5 and 0.500 stay decimals.
  // English does the opposite: 1,500 is fifteen hundred.
  const plain = lang === 'tr'
    ? /^-?[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(text) ? text.replaceAll('.', '') : text
    : /^-?[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(text) ? text.replaceAll(',', '') : text
  if (!/^-?\d+([.,]\d+)?$/.test(plain)) return { error: t(`${f.label} bir sayı olmalı`, `${f.label} must be a number`) }
  const value = Number(plain.replace(',', '.'))
  if (!Number.isFinite(value)) return { error: t(`${f.label} çok büyük`, `${f.label} is too large`) }
  if (f.min !== undefined && value < f.min) return { error: t(`${f.label} en az ${f.min}`, `${f.label} must be at least ${f.min}`) }
  if (f.max !== undefined && value > f.max) return { error: t(`${f.label} en fazla ${f.max}`, `${f.label} must be at most ${f.max}`) }
  return { value }
}

export function parseRecord(
  spec: AppSpec,
  input: Readonly<Record<string, string>>,
): { ok: true; data: RecordData } | { ok: false; errors: Record<string, string> } {
  const results = spec.fields.filter((f) => !f.hidden).map((f) => ({ id: f.id, ...parseField(f, input[f.id] ?? '') }))
  const errors = Object.fromEntries(results.flatMap((r) => (r.error ? [[r.id, r.error]] : [])))
  if (Object.keys(errors).length) return { ok: false, errors }
  const data = Object.fromEntries(results.flatMap((r) => (r.value === undefined ? [] : [[r.id, r.value]])))
  return { ok: true, data }
}

export function runAction(spec: AppSpec, actionId: string, data: RecordData): RecordData {
  const action = spec.actions.find((a) => a.id === actionId)
  if (!action) throw new Error(`Bilinmeyen eylem: ${actionId}`)
  return action.steps.reduce<RecordData>((current, step) => {
    const f = spec.fields.find((x) => x.id === step.field)!
    const raw = step.op === 'set' ? step.value : Number(current[step.field] ?? 0) + step.by
    const clamped = Math.min(f.max ?? Infinity, Math.max(f.min ?? -Infinity, raw))
    return Number.isFinite(clamped) ? { ...current, [step.field]: clamped } : current
  }, data)
}

type Action = AppSpec['actions'][number]

/** The counters of a score tool: its visible numbers. */
export const countersOf = (spec: AppSpec) => spec.fields.filter((f) => f.type === 'number' && !f.hidden)

/** A button that only adds to one counter belongs to that counter. */
export const counterStep = (action: Action) => (action.steps.length === 1 && action.steps[0]!.op === 'add' ? action.steps[0]! : null)

/** A score tool without its own buttons still gets +1 / −1 for every counter. Any other spec is returned as it is. */
export function withCounterKeys(spec: AppSpec): AppSpec {
  if (spec.mode !== 'score' || spec.actions.length) return spec
  return {
    ...spec,
    actions: countersOf(spec).flatMap((f) => [
      { id: `${f.id}__dec`, label: `${f.label} −1`, steps: [{ op: 'add' as const, field: f.id, by: -1 }], confirm: false },
      { id: `${f.id}__inc`, label: `${f.label} +1`, steps: [{ op: 'add' as const, field: f.id, by: 1 }], confirm: false },
    ]),
  }
}

const MAX_SCAN = 100_001

/** "What is the lowest value of this field that gives this status?" by running the real rules in order. */
export function findMinimum(spec: AppSpec, data: RecordData, fieldId: string, statusLabel: string): number | null {
  const f = spec.fields.find((x) => x.id === fieldId && x.type === 'number')
  if (!f) throw new Error(t(`Sayısal alan yok: ${fieldId}`, `No number field: ${fieldId}`))
  const from = Math.ceil(f.min ?? 0)
  if (!Number.isSafeInteger(from) || !Number.isSafeInteger(from + MAX_SCAN)) return null
  const max = Math.floor(f.max ?? Infinity)
  for (let i = 0; i < MAX_SCAN && from + i <= max; i++) {
    const value = from + i
    if (evaluateRecord(spec, { ...data, [fieldId]: value }).status?.label === statusLabel) return value
  }
  return null
}
