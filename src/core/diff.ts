// What an edit would change, computed on the device from the user's real records.
import { evaluateRecord, type Row } from './engine'
import { listParts, type PartKind } from './parts'
import type { AppSpec } from './spec'

const THEME = { paper: 'Kâğıt', midnight: 'Gece' }
const TONE = { good: 'olumlu', warn: 'uyarı', bad: 'olumsuz' }

// The first matching rule wins, so their order is part of the behaviour.
function ruleOrder(before: AppSpec, after: AppSpec): string[] {
  const shared = (spec: AppSpec, other: AppSpec) =>
    spec.rules.map((r) => r.label).filter((label) => other.rules.some((o) => o.label === label))
  const next = shared(after, before)
  return shared(before, after).join() === next.join() ? [] : [`Kural sırası: ${next.join(' → ')}`]
}

function listChanges<T>(kind: string, before: T[], after: T[], key: (i: T) => string, name: (i: T) => string, text: (i: T) => string, raw: (i: T) => string = text): string[] {
  const a = new Map(before.map((i) => [key(i), i]))
  const b = new Map(after.map((i) => [key(i), i]))
  return [...new Set([...a.keys(), ...b.keys()])].flatMap((k) => {
    const x = a.get(k)
    const y = b.get(k)
    if (!x) return [`${kind} eklendi: ${name(y!)} (${text(y!)})`]
    if (!y) return [`${kind} kaldırıldı: ${name(x)}`]
    const renamed = name(x) === name(y) ? name(y) : `${name(x)} → ${name(y)}`
    // Compared as stored: two different formulas can read the same when two fields share a name.
    return name(x) === name(y) && raw(x) === raw(y) ? [] : [`${kind} ${renamed}: ${text(x)} → ${text(y)}`]
  })
}

/** Records that had every result before the edit and would lose one. A record that was already blank does not count. */
export function lostResults(before: AppSpec, after: AppSpec, rows: readonly Row[]): number {
  return rows.filter((row) => {
    const a = evaluateRecord(before, row.data).values
    const b = evaluateRecord(after, row.data).values
    return after.computed.some((c) => b[c.id] === null && a[c.id] !== null && a[c.id] !== undefined)
  }).length
}

const SIGNS: Record<string, string> = { '>=': '≥', '<=': '≤', '!=': '≠', '==': '=', '*': '×', '/': '÷' }

/** A formula as a person reads it: names instead of ids, maths signs instead of code. */
function readable(spec: AppSpec, source: string): string {
  const names = new Map([...spec.fields, ...spec.params, ...spec.computed].map((x) => [x.id, x.label]))
  return source.replace(/>=|<=|!=|==|[*/]|[a-z_][a-z0-9_]*/gi, (token) => SIGNS[token] ?? names.get(token) ?? token)
}

export function diffSpecs(before: AppSpec, after: AppSpec, rows: readonly Row[]) {
  const range = (f: AppSpec['fields'][number]) =>
    `${f.min ?? ''}–${f.max ?? ''}${f.hidden ? ', gizli' : ''}${f.required ? ', zorunlu' : ''}`
  const byId = (i: { id: string }) => i.id
  const byLabel = (i: { label: string }) => i.label
  const parts = new Map([before, after].map((spec) => [spec, listParts(spec)]))
  const detail = (spec: AppSpec, kind: PartKind, id: string) => parts.get(spec)!.find((p) => p.kind === kind && p.id === id)!.detail
  // Which side a part belongs to decides which names its formula is read with.
  const side = <T>(list: readonly T[], item: T) => (list.includes(item) ? before : after)
  const lines = [
    ...(before.title === after.title ? [] : [`Ad: ${before.title} → ${after.title}`]),
    ...(before.theme === after.theme ? [] : [`Tema: ${THEME[before.theme]} → ${THEME[after.theme]}`]),
    ...listChanges('Alan', before.fields, after.fields, byId, byLabel, range),
    ...listChanges('Ayar', before.params, after.params, byId, byLabel, (p) => String(p.value)),
    ...listChanges('Ayar aralığı', before.params, after.params.filter((p) => before.params.some((o) => o.id === p.id)).concat(before.params.filter((o) => !after.params.some((p) => p.id === o.id))), byId, byLabel, (p) => `${p.min}–${p.max}`),
    ...listChanges('Hesap', before.computed, after.computed, byId, byLabel, (c) => readable(side(before.computed, c), c.formula), (c) => c.formula),
    ...listChanges('Kural', before.rules, after.rules, byLabel, byLabel, (r) => readable(side(before.rules, r), r.when), (r) => r.when),
    ...after.rules.flatMap((r) => {
      const old = before.rules.find((o) => o.label === r.label)
      return old && old.tone !== r.tone ? [`Kural ${r.label} rengi: ${TONE[old.tone]} → ${TONE[r.tone]}`] : []
    }),
    ...ruleOrder(before, after),
    ...listChanges('Özet', before.summaries, after.summaries, byId, byLabel, (x) => detail(side(before.summaries, x), 'summary', x.id), (x) => `${x.agg}(${x.of})`),
    ...listChanges('Düğme', before.actions, after.actions, byId, byLabel, (x) => `${detail(side(before.actions, x), 'action', x.id)}${x.confirm ? ' (onaylı)' : ''}`, (x) => JSON.stringify([x.steps, x.confirm])),
  ]
  const changedRows = rows.flatMap((row) => {
    const x = evaluateRecord(before, row.data)
    const y = evaluateRecord(after, row.data)
    const a = x.status?.label ?? '—'
    const b = y.status?.label ?? '—'
    const values = after.computed.flatMap((c) => {
      const from = x.values[c.id]
      const to = y.values[c.id]
      return from !== undefined && from !== to ? [{ label: c.label, from, to }] : []
    })
    return a === b && !values.length ? [] : [{ id: row.id, before: a, after: b, values }]
  })
  return { lines, changedRows, kept: rows.length }
}
