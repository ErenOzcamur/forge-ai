// AppSpec v1: the only thing a model may produce. Shared by the app and forge-generate.
import { z } from 'zod'
import { compile } from './formula'

export const RESERVED = ['constructor', 'prototype', 'min', 'max', 'round', 'abs', 'floor', 'ceil']
const id = z
  .string()
  .regex(/^[a-z][a-z0-9_]{0,31}$/)
  .refine((value) => !RESERVED.includes(value), 'ayrılmış kimlik')
const label = z.string().trim().min(1).max(36)

const field = z.strictObject({
  id,
  type: z.enum(['text', 'number']),
  label,
  required: z.boolean().default(false),
  min: z.number().optional(),
  max: z.number().optional(),
  hidden: z.boolean().default(false),
})

const step = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('add'), field: id, by: z.number() }),
  z.strictObject({ op: z.literal('set'), field: id, value: z.number() }),
])

const schema = z.strictObject({
  schemaVersion: z.literal(1),
  title: z.string().trim().min(1).max(48),
  mode: z.enum(['records', 'score']),
  theme: z.enum(['paper', 'midnight']),
  fields: z.array(field).min(1).max(8),
  params: z.array(z.strictObject({ id, label, value: z.number(), min: z.number(), max: z.number() })).max(4).default([]),
  computed: z.array(z.strictObject({ id, label, formula: z.string() })).max(3).default([]),
  rules: z.array(z.strictObject({ when: z.string(), label, tone: z.enum(['good', 'bad', 'warn']) })).max(4).default([]),
  summaries: z.array(z.strictObject({ id, agg: z.enum(['avg', 'sum', 'count', 'min', 'max']), of: id, label })).max(4).default([]),
  actions: z.array(z.strictObject({ id, label, steps: z.array(step).min(1).max(8), confirm: z.boolean().default(false) })).max(8).default([]),
})

export type AppSpec = z.infer<typeof schema>
export type Field = AppSpec['fields'][number]
export type SpecResult = { ok: true; spec: AppSpec } | { ok: false; errors: string[] }

function crossCheck(spec: AppSpec): string[] {
  const errors: string[] = []
  const seen = new Set<string>()
  for (const item of [...spec.fields, ...spec.params, ...spec.computed, ...spec.summaries, ...spec.actions]) {
    if (seen.has(item.id)) errors.push(`Tekrarlanan kimlik: ${item.id}`)
    seen.add(item.id)
  }
  const numeric = new Set(spec.fields.filter((f) => f.type === 'number').map((f) => f.id))
  for (const f of spec.fields) {
    if (f.min !== undefined && f.max !== undefined && f.min > f.max) errors.push(`${f.label}: min > max`)
  }

  for (const p of spec.params) {
    if (p.value < p.min || p.value > p.max) errors.push(`${p.label}: değer aralık dışında`)
  }

  const readable = new Set([...numeric, ...spec.params.map((p) => p.id)])
  const checkFormula = (source: string, where: string) => {
    try {
      for (const ref of compile(source).refs) {
        if (!readable.has(ref)) errors.push(`${where}: bilinmeyen veya sayısal olmayan alan "${ref}"`)
      }
    } catch (error) {
      errors.push(`${where}: ${(error as Error).message}`)
    }
  }
  // Computed fields may only read number fields and earlier computed fields, so cycles cannot form.
  for (const c of spec.computed) {
    checkFormula(c.formula, c.label)
    readable.add(c.id)
  }
  for (const rule of spec.rules) checkFormula(rule.when, rule.label)
  for (const s of spec.summaries) {
    if (!readable.has(s.of)) errors.push(`${s.label}: özetlenecek sayısal alan yok`)
  }
  for (const action of spec.actions) {
    for (const s of action.steps) {
      if (!numeric.has(s.field)) errors.push(`${action.label}: sayısal alan yok "${s.field}"`)
    }
  }
  return errors
}

export function parseSpec(input: unknown): SpecResult {
  const parsed = schema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, errors: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) }
  }
  const errors = crossCheck(parsed.data)
  return errors.length ? { ok: false, errors } : { ok: true, spec: parsed.data }
}

/** Stored records stay readable only if no field disappears or changes type. */
export function checkEdit(before: AppSpec, after: AppSpec): string[] {
  const errors = before.fields.flatMap((old) => {
    const next = after.fields.find((f) => f.id === old.id)
    if (!next) return [`"${old.label}" alanı silinemez, yalnız gizlenebilir`]
    return next.type === old.type ? [] : [`"${old.label}" alanının türü değiştirilemez`]
  })
  return before.mode === after.mode ? errors : [...errors, 'Aracın türü değiştirilemez']
}

/** An older definition that is safe to re-apply: fields added since then stay, hidden. */
export function restoreSpec(current: AppSpec, older: AppSpec): AppSpec {
  const added = current.fields.filter((f) => !older.fields.some((o) => o.id === f.id))
  return { ...older, fields: [...older.fields, ...added.map((f) => ({ ...f, hidden: true, required: false }))] }
}
