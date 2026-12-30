import { useEffect, useState, type CSSProperties } from 'react'
import { ADDED, diffSpecs, lostResults, REMOVED } from '../../core/diff'
import { evaluateRecord, findMinimum, parseRecord, type RecordData, type Row } from '../../core/engine'
import { checkEdit, parseSpec, type AppSpec } from '../../core/spec'
import type { Version } from '../../data/repo'
import { Icon, message, Sheet, show } from '../../ui/kit'
import { count, lang, locale, t, typed } from '../../core/i18n'

const toneOf = (spec: AppSpec, label: string) => spec.rules.find((r) => r.label === label)?.tone ?? ''
const delay = (i: number) => ({ '--i': i }) as CSSProperties

/** Splits a diff sentence for display only: "what: before → after". The full text is always shown. */
function DiffLine({ line, index }: { line: string; index: number }) {
  const cut = line.indexOf(': ')
  const [head, body] = cut < 0 ? [line, ''] : [line.slice(0, cut), line.slice(cut + 2)]
  const kind = head.endsWith(` ${ADDED}`) ? 'add' : head.endsWith(` ${REMOVED}`) ? 'remove' : 'change'
  const arrow = kind === 'change' ? body.lastIndexOf(' → ') : -1
  return (
    <div className={`diffline ${kind}`} style={delay(index)}>
      <Icon name={kind === 'add' ? 'plus' : kind === 'remove' ? 'close' : 'swap'} size={16} />
      <span>{head}</span>
      {body && <span className="mono">{arrow < 0 ? body : <>{body.slice(0, arrow)} → <ins>{body.slice(arrow + 3)}</ins></>}</span>}
    </div>
  )
}

const rowName = (spec: AppSpec, data: RecordData) => {
  const first = spec.fields.find((f) => !f.hidden && data[f.id] !== undefined)
  return first ? show(data[first.id]) : t('Kayıt', 'Record')
}

/** Real checks run against this draft and the user's real rows. */
function inspect(before: AppSpec, after: AppSpec, rows: Row[]) {
  const lost = lostResults(before, after, rows)
  return [
    { name: t('Yapı, kimlikler ve formüller geçerli', 'Structure, ids and formulas are valid'), ok: parseSpec(after).ok },
    { name: t('Mevcut alanlar ve türleri korunuyor', 'Existing fields and their types are kept'), ok: checkEdit(before, after).length === 0 },
    { name: lost ? t(`${lost} kaydın hesabı boş kalıyor`, `${count(lost, '', 'record')} would lose a result`) : t(`${rows.length} kayıt yeni kurallarla hesaplandı`, `${count(rows.length, '', 'record')} calculated with the new rules`), ok: lost === 0, warnOnly: true },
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
  const blocked = checks.some((c) => !c.ok && !c.warnOnly)
  return (
    <Sheet title={t('Değişiklik önizlemesi', 'Change preview')} onClose={onClose}>
      <p className="impact"><span><b>{diff.kept}</b> {t('kayıt korunacak', diff.kept === 1 ? 'record kept' : 'records kept')}</span><i>{' · '}</i><span><b>{diff.changedRows.length}</b> {t('sonuç değişecek', diff.changedRows.length === 1 ? 'result changes' : 'results change')}</span></p>
      {diff.lines.length === 0 && <p className="muted">{t('Bu istek araçta bir fark yaratmadı.', 'This request made no difference to the tool.')}</p>}
      <div className="diff">{diff.lines.map((line, i) => <DiffLine key={line} line={line} index={i} />)}</div>
      {diff.changedRows.length > 0 && (
        <div className="list">
          {diff.changedRows.map((change, i) => (
            <div key={change.id} className="row changed">
              <span className="grow">
                <span className="title">{rowName(after, rows.find((r) => r.id === change.id)!.data)}</span>
                <span className="mono pairs">{change.values.map((v) => <span key={v.label}>{v.label} {show(v.from)} → <b>{show(v.to)}</b></span>)}</span>
              </span>
              {change.before === change.after
                ? change.after !== '—' && <span className={`tag ${toneOf(after, change.after)}`}>{change.after}</span>
                : (
                  <span className="swap" style={delay(i)}>
                    <del className={`tag ${toneOf(before, change.before)}`}>{change.before}</del>
                    <Icon name="chevron" size={14} />
                    <ins className={`tag ${toneOf(after, change.after)}`}>{change.after}</ins>
                  </span>
                )}
            </div>
          ))}
        </div>
      )}
      <div className="checks">
        <p className="mono muted">{t('Kontroller', 'Checks')} {passed}/{checks.length}</p>
        {checks.map((c) => <p key={c.name} className={c.ok ? undefined : 'error'}><Icon name={c.ok ? 'check' : 'close'} size={16} />{c.name}</p>)}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button className="btn" onClick={onClose}>{t('Vazgeç', 'Cancel')}</button>
        <button className="btn primary" disabled={saving || blocked || diff.lines.length === 0} onClick={onApply}>{saving ? t('Uygulanıyor', 'Applying') : t('Uygula', 'Apply')}</button>
      </div>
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
    <Sheet title={t('Dene', 'Try')} onClose={onClose}>
      {params.map((p) => (
        <div key={p.id} className="setting">
          <span>{p.label}</span>
          <input className="input figure" type="number" inputMode="decimal" aria-label={t(`${p.label} değeri`, `${p.label} value`)} value={p.value} onChange={(e) => set(p.id, e.target.valueAsNumber)} />
          <label className="field mono"><span className="measure"><span>{p.min}</span><span>{p.max}</span></span>
            <input type="range" min={p.min} max={p.max} step={1} value={p.value} aria-label={p.label} onChange={(e) => set(p.id, Number(e.target.value))} />
          </label>
        </div>
      ))}
      <p className="mono muted">{count(changed.size, 'sonuç değişiyor', 'result changes', 'results change')} · {t('henüz kaydedilmedi', 'not saved yet')}</p>
      <div className="list">
        {rows.map((row) => {
          const { status } = evaluateRecord(next, row.data)
          return (
            <div key={`${row.id}-${status?.label}`} className={`row ${changed.has(row.id) ? 'changed' : ''}`}>
              <span className="grow title">{rowName(spec, row.data)}</span>
              {status && <span className={`tag ${status.tone}`}>{status.label}</span>}
            </div>
          )
        })}
      </div>
      <button className="btn primary" disabled={!dirty} onClick={() => onReview(next)}>{t('Değişikliği incele', 'Review the change')}</button>
    </Sheet>
  )
}

/** "What do I need in this field so the row gets this status?" Solved by running the formulas. */
export function GoalSheet({ spec, row, onClose }: { spec: AppSpec; row: Row; onClose: () => void }) {
  const fields = spec.fields.filter((f) => f.type === 'number' && !f.hidden)
  const [fieldId, setFieldId] = useState(fields.at(-1)!.id)
  const [status, setStatus] = useState(Math.max(0, spec.rules.findIndex((r) => r.tone === 'good')))
  const rule = spec.rules[status]!
  const value = findMinimum(spec, row.data, fieldId, rule.label)
  const at = (v: number) => evaluateRecord(spec, { ...row.data, [fieldId]: v })
  const field = fields.find((f) => f.id === fieldId)!

  return (
    <Sheet title={t('Hedef bul', 'Goal seek')} onClose={onClose}>
      <label className="field">{t('Hangi alan?', 'Which field?')}
        <select className="input" value={fieldId} onChange={(e) => setFieldId(e.target.value)}>
          {fields.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
        </select>
      </label>
      <label className="field">{t('Hangi sonuç?', 'Which result?')}
        <select className="input" value={status} onChange={(e) => setStatus(Number(e.target.value))}>
          {spec.rules.map((r, i) => <option key={r.label} value={i}>{r.label}</option>)}
        </select>
      </label>
      {value === null
        ? <p className="card">{t(`“${rule.label}” sonucunu veren bir değer bulunamadı (100.000 adıma kadar arandı).`, `No value gives “${rule.label}” (searched up to 100,000 steps).`)}</p>
        : (
          <div className="result">
            <p>{lang === 'tr' ? <>{rowName(spec, row.data)} için en düşük <b>{field.label}</b></> : <>Lowest <b>{field.label}</b> for {rowName(spec, row.data)}</>}</p>
            <p className="figure">{show(value)}</p>
            {[value - 1, value].filter((v) => v >= (field.min ?? 0)).map((v) => (
              <p key={v} className="mono muted">{field.label} {v} → {spec.computed.map((c) => `${c.label} ${show(at(v).values[c.id])}`).join(', ')} {at(v).status?.label}</p>
            ))}
          </div>
        )}
      <p className="hint">{t('Tam sayılarla hesaplanır. Kayda hiçbir şey yazılmaz.', 'Calculated with whole numbers. Nothing is written to the record.')}</p>
    </Sheet>
  )
}

export function HistorySheet({ load, current, onTry, onClose }: { load: () => Promise<Version[]>; current: number; onTry: (v: Version) => void; onClose: () => void }) {
  const [versions, setVersions] = useState<Version[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    load().then(setVersions, (e) => setError(message(e)))
  }, [load])
  const SOURCE = { text: t('yazıyla', 'by typing'), sketch: t('çizimden', 'from a sketch'), manual: t('elle', 'by hand'), restore: t('geri alma', 'restored') }
  return (
    <Sheet title={t('Sürümler', 'Versions')} onClose={onClose}>
      {error && <p className="error" role="alert">{error}</p>}
      {!versions && !error && <p className="mono muted pulse">{t('yükleniyor', 'loading')}</p>}
      <div className="list">
        {versions?.map((v) => (
          <div key={v.revision} className="row">
            <span className="grow"><span className="title">v{v.revision} · {SOURCE[v.source]}</span><span className="mono muted">{new Date(v.createdAt).toLocaleString(locale)}</span></span>
            {v.revision === current ? <span className="tag good">{t('etkin', 'active')}</span> : <button className="btn quiet" onClick={() => onTry(v)}>{t('Bu sürüme dön', 'Go back to this version')}</button>}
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
    Object.fromEntries(spec.fields.map((f) => [f.id, f.type === 'number' ? typed(row?.data[f.id] ?? '') : String(row?.data[f.id] ?? '')])))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [asking, setAsking] = useState(false)

  const submit = () => {
    const result = parseRecord(spec, input)
    if (!result.ok) return setErrors(result.errors)
    setErrors({})
    // Hidden fields keep their stored values.
    const edited = new Set(spec.fields.filter((f) => !f.hidden).map((f) => f.id))
    const kept = Object.fromEntries(Object.entries(row?.data ?? {}).filter(([key]) => !edited.has(key)))
    onSave({ ...result.data, ...kept })
  }

  return (
    <Sheet title={row ? t('Kaydı düzenle', 'Edit record') : t('Yeni kayıt', 'New record')} onClose={onClose}>
      <form style={{ display: 'contents' }} onSubmit={(e) => { e.preventDefault(); submit() }}>
        {spec.fields.filter((f) => !f.hidden).map((f) => (
          <label key={f.id} className="field">{f.label}{f.required && ' *'}
            <input className="input" inputMode={f.type === 'number' ? 'decimal' : 'text'} value={input[f.id]} aria-invalid={Boolean(errors[f.id])}
              onChange={(e) => setInput({ ...input, [f.id]: e.target.value })} />
            {errors[f.id] && <span className="error">{errors[f.id]}</span>}
          </label>
        ))}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary" disabled={saving}>{saving ? t('Kaydediliyor', 'Saving') : t('Kaydet', 'Save')}</button>
      </form>
      {onDelete && (asking
        ? <button className="btn danger" disabled={saving} onClick={onDelete}>{t('Evet, bu kaydı sil', 'Yes, delete this record')}</button>
        : <button className="btn ghost danger" onClick={() => setAsking(true)}><Icon name="trash" size={18} />{t('Kaydı sil', 'Delete record')}</button>)}
    </Sheet>
  )
}
