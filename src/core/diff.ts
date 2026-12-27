// What an edit would change, computed on the device from the user's real records.
import { evaluateRecord, type Row } from './engine'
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
    ...listChanges('Ayar aralığı', before.params, after.params.filter((p) => before.params.some((o) => o.id === p.id)).concat(before.params.filter((o) => !after.params.some((p) => p.id === o.id))), byId, byLabel, (p) => `${p.min}–${p.max}`),
    ...listChanges('Hesap', before.computed, after.computed, byId, byLabel, (c) => c.formula),
    ...listChanges('Kural', before.rules, after.rules, byLabel, byLabel, (r) => r.when),
    ...after.rules.flatMap((r) => {
      const old = before.rules.find((o) => o.label === r.label)
      return old && old.tone !== r.tone ? [`Kural ${r.label} rengi: ${TONE[old.tone]} → ${TONE[r.tone]}`] : []
    }),
    ...ruleOrder(before, after),
    ...listChanges('Özet', before.summaries, after.summaries, byId, byLabel, (x) => `${x.agg}(${x.of})`),
    ...listChanges('Düğme', before.actions, after.actions, byId, byLabel, (x) => `${JSON.stringify(x.steps)}${x.confirm ? ' onaylı' : ''}`),
  ]
  const changedRows = rows.flatMap((row) => {
    const a = evaluateRecord(before, row.data).status?.label ?? '—'
    const b = evaluateRecord(after, row.data).status?.label ?? '—'
    return a === b ? [] : [{ id: row.id, before: a, after: b }]
  })
  return { lines, changedRows, kept: rows.length }
}
