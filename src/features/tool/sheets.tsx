import { useEffect, useState } from 'react'
import { diffSpecs } from '../../core/diff'
import { evaluateRecord, findMinimum, parseRecord, type RecordData, type Row } from '../../core/engine'
import { checkEdit, parseSpec, type AppSpec } from '../../core/spec'
import type { Version } from '../../data/repo'
import { message, Sheet, show } from '../../ui/kit'

const rowName = (spec: AppSpec, data: RecordData) => {
  const first = spec.fields.find((f) => !f.hidden && data[f.id] !== undefined)
  return first ? show(data[first.id]) : 'Kayıt'
}

/** Real checks run against this draft and the user's real rows. */
function inspect(before: AppSpec, after: AppSpec, rows: Row[]) {
  const computable = rows.every((row) => {
    const { values } = evaluateRecord(after, row.data)
    return after.computed.every((c) => values[c.id] !== undefined)
  })
  return [
    { name: 'Yapı, kimlikler ve formüller geçerli', ok: parseSpec(after).ok },
    { name: 'Mevcut alanlar ve türleri korunuyor', ok: checkEdit(before, after).length === 0 },
    { name: `${rows.length} kayıt yeni kurallarla hesaplandı`, ok: computable },
  ]
}

interface ChangeProps {
  before: AppSpec
  after: AppSpec
  rows: Row[]
  saving: boolean
  error: string | null
  onApply: () => void
  onClose: () => void
}

export function ChangeSheet({ before, after, rows, saving, error, onApply, onClose }: ChangeProps) {
  const diff = diffSpecs(before, after, rows)
  const checks = inspect(before, after, rows)
  const passed = checks.filter((c) => c.ok).length
  return (
    <Sheet title="Değişiklik önizlemesi" onClose={onClose}>
      <p className="mono">{diff.kept} kayıt korunacak · {diff.changedRows.length} sonuç değişecek</p>
      {diff.lines.length === 0 && <p className="muted">Bu istek araçta bir fark yaratmadı.</p>}
      {diff.lines.map((line) => <div key={line} className="diffline">{line}</div>)}
      {diff.changedRows.length > 0 && (
        <div className="list">
          {diff.changedRows.map((change) => (
            <div key={change.id} className="row changed">
              <span className="grow">{rowName(after, rows.find((r) => r.id === change.id)!.data)}</span>
              <span className="mono">{change.before} → {change.after}</span>
            </div>
          ))}
        </div>
      )}
      <details>
        <summary className="mono">Kontroller {passed}/{checks.length}</summary>
        {checks.map((c) => <p key={c.name} className={c.ok ? 'muted' : 'error'}>{c.ok ? '✓' : '✗'} {c.name}</p>)}
      </details>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn primary" disabled={saving || passed < checks.length || diff.lines.length === 0} onClick={onApply}>{saving ? 'Uygulanıyor' : 'Uygula'}</button>
      <button className="btn" onClick={onClose}>Vazgeç</button>
    </Sheet>
  )
}

/** Try settings without saving: rows are recomputed on every slider move. */
export function Playground({ spec, rows, onReview, onClose }: { spec: AppSpec; rows: Row[]; onReview: (next: AppSpec) => void; onClose: () => void }) {
  const [params, setParams] = useState(spec.params)
  const next = { ...spec, params }
  const changed = new Set(diffSpecs(spec, next, rows).changedRows.map((r) => r.id))
  const dirty = params.some((p, i) => p.value !== spec.params[i]!.value)
  const set = (id: string, raw: number) =>
    setParams(params.map((p) => (p.id === id && Number.isFinite(raw) ? { ...p, value: Math.min(p.max, Math.max(p.min, raw)) } : p)))

  return (
    <Sheet title="Dene" onClose={onClose}>
      {params.map((p) => (
        <div key={p.id}>
          <label className="field">{p.label}
            <input type="range" min={p.min} max={p.max} step={1} value={p.value} onChange={(e) => set(p.id, Number(e.target.value))} />
          </label>
          <input className="input mono" type="number" inputMode="decimal" aria-label={`${p.label} değeri`} value={p.value} onChange={(e) => set(p.id, e.target.valueAsNumber)} />
        </div>
      ))}
      <p className="mono">{changed.size} sonuç değişiyor · henüz kaydedilmedi</p>
      <div className="list">
        {rows.map((row) => {
          const { status } = evaluateRecord(next, row.data)
          return (
            <div key={`${row.id}-${status?.label}`} className={`row ${changed.has(row.id) ? 'changed' : ''}`}>
              <span className="grow">{rowName(spec, row.data)}</span>
              {status && <span className={`tag ${status.tone}`}>{status.label}</span>}
            </div>
          )
        })}
      </div>
      <button className="btn primary" disabled={!dirty} onClick={() => onReview(next)}>Değişikliği incele</button>
    </Sheet>
  )
}

/** "What do I need in this field so the row gets this status?" Solved by running the formulas. */
export function GoalSheet({ spec, row, onClose }: { spec: AppSpec; row: Row; onClose: () => void }) {
  const fields = spec.fields.filter((f) => f.type === 'number' && !f.hidden)
  const [fieldId, setFieldId] = useState(fields.at(-1)!.id)
  const [status, setStatus] = useState(Math.max(0, spec.rules.findIndex((r) => r.tone === 'good')))
  const rule = spec.rules[status]!
  const value = findMinimum(spec, row.data, fieldId, rule.when)
  const at = (v: number) => evaluateRecord(spec, { ...row.data, [fieldId]: v })
  const field = fields.find((f) => f.id === fieldId)!

  return (
    <Sheet title="Hedef bul" onClose={onClose}>
      <label className="field">Hangi alan?
        <select className="input" value={fieldId} onChange={(e) => setFieldId(e.target.value)}>
          {fields.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
        </select>
      </label>
      <label className="field">Hangi sonuç?
        <select className="input" value={status} onChange={(e) => setStatus(Number(e.target.value))}>
          {spec.rules.map((r, i) => <option key={r.label} value={i}>{r.label}</option>)}
        </select>
      </label>
      {value === null
        ? <p className="card">Bu koşullarda “{rule.label}” sonucuna ulaşılamıyor.</p>
        : (
          <div className="card">
            <p>{rowName(spec, row.data)} için en düşük <b>{field.label}</b></p>
            <p className="figure">{show(value)}</p>
            {[value - 1, value].filter((v) => v >= (field.min ?? 0)).map((v) => (
              <p key={v} className="mono">{field.label} {v} → {spec.computed.map((c) => `${c.label} ${show(at(v).values[c.id])}`).join(', ')} {at(v).status?.label}</p>
            ))}
          </div>
        )}
      <p className="muted">Tam sayılarla hesaplanır. Kayda hiçbir şey yazılmaz.</p>
    </Sheet>
  )
}

export function HistorySheet({ load, current, onTry, onClose }: { load: () => Promise<Version[]>; current: number; onTry: (v: Version) => void; onClose: () => void }) {
  const [versions, setVersions] = useState<Version[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    load().then(setVersions, (e) => setError(message(e)))
  }, [load])
  const SOURCE = { text: 'yazıyla', sketch: 'çizimden', manual: 'elle', restore: 'geri alma' }
  return (
    <Sheet title="Sürümler" onClose={onClose}>
      {error && <p className="error" role="alert">{error}</p>}
      {!versions && !error && <p className="mono muted pulse">yükleniyor</p>}
      <div className="list">
        {versions?.map((v) => (
          <div key={v.revision} className="row">
            <span className="grow">v{v.revision} · {SOURCE[v.source]}<br /><span className="mono muted">{new Date(v.createdAt).toLocaleString('tr-TR')}</span></span>
            {v.revision === current ? <span className="tag good">etkin</span> : <button className="btn" onClick={() => onTry(v)}>Bu sürüme dön</button>}
          </div>
        ))}
      </div>
    </Sheet>
  )
}

export function RecordSheet({ spec, row, saving, error, onSave, onDelete, onClose }: {
  spec: AppSpec; row: Row | null; saving: boolean; error: string | null
  onSave: (data: RecordData) => void; onDelete: (() => void) | null; onClose: () => void
}) {
  const [input, setInput] = useState<Record<string, string>>(() =>
    Object.fromEntries(spec.fields.map((f) => [f.id, String(row?.data[f.id] ?? '').replace('.', f.type === 'number' ? ',' : '.')])))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [asking, setAsking] = useState(false)

  const submit = () => {
    const result = parseRecord(spec, input)
    if (!result.ok) return setErrors(result.errors)
    setErrors({})
    // Hidden fields keep their stored values.
    const kept = Object.fromEntries(spec.fields.filter((f) => f.hidden && row?.data[f.id] !== undefined).map((f) => [f.id, row!.data[f.id]!]))
    onSave({ ...result.data, ...kept })
  }

  return (
    <Sheet title={row ? 'Kaydı düzenle' : 'Yeni kayıt'} onClose={onClose}>
      <form style={{ display: 'contents' }} onSubmit={(e) => { e.preventDefault(); submit() }}>
        {spec.fields.filter((f) => !f.hidden).map((f) => (
          <label key={f.id} className="field">{f.label}{f.required && ' *'}
            <input className="input" inputMode={f.type === 'number' ? 'decimal' : 'text'} value={input[f.id]} aria-invalid={Boolean(errors[f.id])}
              onChange={(e) => setInput({ ...input, [f.id]: e.target.value })} />
            {errors[f.id] && <span className="error">{errors[f.id]}</span>}
          </label>
        ))}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary" disabled={saving}>{saving ? 'Kaydediliyor' : 'Kaydet'}</button>
      </form>
      {onDelete && (asking
        ? <button className="btn danger" disabled={saving} onClick={onDelete}>Evet, bu kaydı sil</button>
        : <button className="btn ghost danger" onClick={() => setAsking(true)}>Kaydı sil</button>)}
    </Sheet>
  )
}
