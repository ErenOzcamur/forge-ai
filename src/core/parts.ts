// One part of a tool (a field, a computed value, a summary, a rule, a button) and the small edits made to it on the device.
import { compile } from './formula'
import { checkEdit, parseSpec, RESERVED, type AppSpec, type SpecResult } from './spec'
import { t } from './i18n'

export type PartKind = 'field' | 'computed' | 'summary' | 'rule' | 'action'
export interface Part {
  kind: PartKind
  /** Rules have no id; their label identifies them. */
  id: string
}
export interface PartInfo extends Part {
  kindName: string
  label: string
  detail: string
  hidden: boolean
}

const AGG = { avg: t('ortalama', 'average'), sum: t('toplam', 'total'), count: t('adet', 'count'), min: t('en düşük', 'lowest'), max: t('en yüksek', 'highest') }
const signed = (n: number) => `${n < 0 ? '−' : '+'}${Math.abs(n)}`

export function listParts(spec: AppSpec): PartInfo[] {
  const labelOf = (id: string) => [...spec.fields, ...spec.computed].find((x) => x.id === id)?.label ?? id
  const range = (min?: number, max?: number) => (min === undefined && max === undefined ? '' : `, ${min ?? ''}–${max ?? ''}`)
  const info = (kind: PartKind, kindName: string, id: string, label: string, detail: string, hidden = false): PartInfo =>
    ({ kind, kindName, id, label, detail, hidden })
  return [
    ...spec.fields.map((f) => info('field', t('Alan', 'Field'), f.id, f.label, `${f.type === 'number' ? t('sayı', 'number') : t('metin', 'text')}${range(f.min, f.max)}`, f.hidden)),
    ...spec.computed.map((c) => info('computed', t('Hesap', 'Calculation'), c.id, c.label, c.formula)),
    ...spec.summaries.map((s) => info('summary', t('Özet', 'Summary'), s.id, s.label, `${AGG[s.agg]}: ${labelOf(s.of)}`)),
    ...spec.rules.map((r) => info('rule', t('Kural', 'Rule'), r.label, r.label, r.when)),
    ...spec.actions.map((a) => info('action', t('Düğme', 'Button'), a.id, a.label,
      a.steps.map((s) => `${labelOf(s.field)} ${s.op === 'add' ? signed(s.by) : `= ${s.value}`}`).join(', '))),
  ]
}

const SIGNS: Record<string, string> = { '>=': '≥', '<=': '≤', '!=': '≠', '==': '=', '*': '×', '/': '÷' }

/** A formula as a person reads it: names instead of ids, maths signs instead of code. */
export function readable(spec: AppSpec, source: string): string {
  const names = new Map([...spec.fields, ...spec.params, ...spec.computed].map((x) => [x.id, x.label]))
  return source.replace(/>=|<=|!=|==|[*/]|[a-z_][a-z0-9_]*/gi, (token) => SIGNS[token] ?? names.get(token) ?? token)
}

/** What a part does, for the screen. `detail` keeps the stored formula, which the model needs. */
export const describePart = (spec: AppSpec, part: PartInfo): string =>
  part.kind === 'computed' || part.kind === 'rule' ? readable(spec, part.detail) : part.detail

export const findPart = (spec: AppSpec, part: Part): PartInfo | null =>
  listParts(spec).find((p) => p.kind === part.kind && p.id === part.id) ?? null

/** Labels of everything that reads this part. Only a computed value can be read by others. */
export function dependents(spec: AppSpec, part: Part): string[] {
  if (part.kind !== 'computed') return []
  const reads = (source: string) => compile(source).refs.includes(part.id)
  return [
    ...spec.computed.filter((c) => c.id !== part.id && reads(c.formula)),
    ...spec.rules.filter((r) => reads(r.when)),
    ...spec.summaries.filter((s) => s.of === part.id),
  ].map((x) => x.label)
}

const isPart = (part: Part) => (item: { id?: string; label: string }) => (part.kind === 'rule' ? item.label : item.id) === part.id

export function renamePart(spec: AppSpec, part: Part, label: string): AppSpec {
  const rename = <T extends { id?: string; label: string }>(items: T[]): T[] => items.map((x) => (isPart(part)(x) ? { ...x, label } : x))
  switch (part.kind) {
    case 'field': return { ...spec, fields: rename(spec.fields) }
    case 'computed': return { ...spec, computed: rename(spec.computed) }
    case 'summary': return { ...spec, summaries: rename(spec.summaries) }
    case 'rule': return { ...spec, rules: rename(spec.rules) }
    case 'action': return { ...spec, actions: rename(spec.actions) }
  }
}

export function removePart(spec: AppSpec, part: Part): AppSpec {
  const without = <T extends { id?: string; label: string }>(items: T[]): T[] => items.filter((x) => !isPart(part)(x))
  switch (part.kind) {
    case 'field': return { ...spec, fields: without(spec.fields) }
    case 'computed': return { ...spec, computed: without(spec.computed) }
    case 'summary': return { ...spec, summaries: without(spec.summaries) }
    case 'rule': return { ...spec, rules: without(spec.rules) }
    case 'action': return { ...spec, actions: without(spec.actions) }
  }
}

export const toggleHidden = (spec: AppSpec, fieldId: string): AppSpec =>
  ({ ...spec, fields: spec.fields.map((f) => (f.id === fieldId ? { ...f, hidden: !f.hidden } : f)) })

const LATIN: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' }
const MAX_SLUG = 24

function freshId(spec: AppSpec, label: string): string {
  const base = label.toLocaleLowerCase('tr-TR').replace(/[çğıöşü]/g, (ch) => LATIN[ch]!)
    .replace(/[^a-z0-9]+/g, '_').replace(/^[^a-z]+|_+$/g, '').slice(0, MAX_SLUG) || 'hesap'
  const taken = new Set([...RESERVED, ...[...spec.fields, ...spec.params, ...spec.computed, ...spec.summaries, ...spec.actions].map((x) => x.id)])
  for (let n = 1; ; n++) {
    const id = n === 1 ? base : `${base}_${n}`
    if (!taken.has(id)) return id
  }
}

/** Teach by Example writes its formula here: into an existing computed value, or a new one with this name. */
export function setComputed(spec: AppSpec, target: { id: string } | { label: string }, formula: string): AppSpec {
  if ('id' in target) return { ...spec, computed: spec.computed.map((c) => (c.id === target.id ? { ...c, formula } : c)) }
  return { ...spec, computed: [...spec.computed, { id: freshId(spec, target.label), label: target.label, formula }] }
}

/** Every device-made edit passes the same gate as a model's answer, plus two rules the screen relies on. */
export function validateEdit(before: AppSpec, after: AppSpec): SpecResult {
  const parsed = parseSpec(after)
  if (!parsed.ok) return parsed
  const labels = parsed.spec.rules.map((r) => r.label)
  const errors = [
    ...checkEdit(before, parsed.spec),
    ...(parsed.spec.fields.every((f) => f.hidden) ? [t('En az bir alan görünür kalmalı', 'At least one field must stay visible')] : []),
    ...[...new Set(labels.filter((label, i) => labels.indexOf(label) !== i))].map((label) => t(`Aynı adda iki kural olamaz: ${label}`, `Two rules cannot share a name: ${label}`)),
  ]
  return errors.length ? { ok: false, errors } : parsed
}

const MAX_DETAIL = 200

/** The edit request for one part: the model is told which part, and to leave the rest alone. */
export function partPrompt(part: PartInfo, request: string): string {
  const detail = part.detail.slice(0, MAX_DETAIL)
  const where = part.kind === 'rule' ? detail : `${t('kimlik', 'id')}: ${part.id}; ${detail}`
  return t(`Yalnız şu parçayı değiştir: ${part.kindName} "${part.label}" (${where}). Başka parçaya dokunma.\n${request}`, `Change only this part: ${part.kindName} "${part.label}" (${where}). Leave the other parts alone.\n${request}`)
}
