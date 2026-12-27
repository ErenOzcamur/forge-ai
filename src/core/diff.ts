// What an edit would change, computed on the device from the user's real records.
import { evaluateRecord, type RecordData } from './engine'
import type { AppSpec } from './spec'

export interface Row {
  id: string
  data: RecordData
}

const THEME = { paper: 'Kâğıt', midnight: 'Gece' }

function listChanges<T>(kind: string, before: T[], after: T[], key: (i: T) => string, name: (i: T) => string, text: (i: T) => string): string[] {
  const a = new Map(before.map((i) => [key(i), i]))
  const b = new Map(after.map((i) => [key(i), i]))
  return [...new Set([...a.keys(), ...b.keys()])].flatMap((k) => {
    const x = a.get(k)
    const y = b.get(k)
    if (!x) return [`${kind} eklendi: ${name(y!)} (${text(y!)})`]
    if (!y) return [`${kind} kaldırıldı: ${name(x)}`]
    const renamed = name(x) === name(y) ? name(y) : `${name(x)} → ${name(y)}`
    return name(x) === name(y) && text(x) === text(y) ? [] : [`${kind} ${renamed}: ${text(x)} → ${text(y)}`]
  })
}

export function diffSpecs(before: AppSpec, after: AppSpec, rows: readonly Row[]) {
  const range = (f: AppSpec['fields'][number]) =>
    `${f.min ?? ''}–${f.max ?? ''}${f.hidden ? ', gizli' : ''}${f.required ? ', zorunlu' : ''}`
  const byId = (i: { id: string }) => i.id
  const byLabel = (i: { label: string }) => i.label
  const lines = [
    ...(before.title === after.title ? [] : [`Ad: ${before.title} → ${after.title}`]),
    ...(before.theme === after.theme ? [] : [`Tema: ${THEME[before.theme]} → ${THEME[after.theme]}`]),
    ...listChanges('Alan', before.fields, after.fields, byId, byLabel, range),
    ...listChanges('Ayar', before.params, after.params, byId, byLabel, (p) => String(p.value)),
    ...listChanges('Hesap', before.computed, after.computed, byId, byLabel, (c) => c.formula),
    ...listChanges('Kural', before.rules, after.rules, byLabel, byLabel, (r) => r.when),
    ...listChanges('Özet', before.summaries, after.summaries, byId, byLabel, (x) => `${x.agg}(${x.of})`),
    ...listChanges('Düğme', before.actions, after.actions, byId, byLabel, (x) => JSON.stringify(x.steps)),
  ]
  const changedRows = rows.flatMap((row) => {
    const a = evaluateRecord(before, row.data).status?.label ?? '—'
    const b = evaluateRecord(after, row.data).status?.label ?? '—'
    return a === b ? [] : [{ id: row.id, before: a, after: b }]
  })
  return { lines, changedRows, kept: rows.length }
}
