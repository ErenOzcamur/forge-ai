import { useState } from 'react'
import { evaluateRecord } from '../core/engine'
import type { AppSpec } from '../core/spec'
import type { Repo, Source } from '../data/repo'
import { back, go, message, show } from '../ui/kit'

export interface Draft {
  id: string
  spec: AppSpec
  source: Source
  note: string
  uncertain: string[]
}

interface Props {
  repo: Repo
  draft: Draft
  onChange: (draft: Draft) => void
  onDone: () => void
}

/** The generated tool before it is saved. Uncertain labels from a sketch can be corrected here. */
export function Studio({ repo, draft, onChange, onDone }: Props) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { spec } = draft
  const empty = evaluateRecord(spec, {})

  const rename = (patch: Partial<AppSpec>) => onChange({ ...draft, spec: { ...spec, ...patch } })
  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      await repo.createTool(draft.id, spec, draft.source)
      onDone()
      location.replace(`#/tool/${draft.id}`)
    } catch (failure) {
      setError(message(failure))
      setSaving(false)
    }
  }
  const invalid = !spec.title.trim() || spec.fields.some((f) => !f.label.trim())

  return (
    <>
      <header className="bar">
        <button className="btn ghost icon" onClick={back} aria-label="Geri">←</button>
        <span className="grow mono muted">taslak · {draft.note}</span>
      </header>
      <label className="field">Aracın adı
        <input className="input" maxLength={48} value={spec.title} onChange={(e) => rename({ title: e.target.value })} />
      </label>
      {draft.uncertain.length > 0 && <p className="card">Emin olamadıklarım: {draft.uncertain.join(', ')}. Adları kontrol et.</p>}
      <div className="blueprint">
        {spec.fields.map((field, i) => (
          <div key={field.id} className="block" style={{ animationDelay: `${i * 40}ms` }}>
            <label className="field">{field.type === 'number' ? 'Sayı alanı' : 'Metin alanı'}{field.min !== undefined && ` · ${field.min}–${field.max ?? ''}`}
              <input className="input" maxLength={36} value={field.label}
                onChange={(e) => rename({ fields: spec.fields.map((f) => (f.id === field.id ? { ...f, label: e.target.value } : f)) })} />
            </label>
          </div>
        ))}
        {spec.computed.map((c) => <div key={c.id} className="block"><p>{c.label}</p><p className="mono muted">{c.formula}</p></div>)}
        {spec.params.map((p) => <div key={p.id} className="block">{p.label}: <span className="mono">{show(empty.values[p.id])}</span></div>)}
        {spec.rules.map((r) => <div key={r.label} className="block"><span className={`tag ${r.tone}`}>{r.label}</span> <span className="mono muted">{r.when}</span></div>)}
        {spec.summaries.map((s) => <div key={s.id} className="block">Özet: {s.label}</div>)}
        {spec.actions.map((a) => <div key={a.id} className="block">Düğme: {a.label}</div>)}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn primary" disabled={saving || invalid} onClick={save}>{saving ? 'Kaydediliyor' : 'Kaydet ve kullan'}</button>
      <button className="btn" onClick={() => { onDone(); go('') }}>Vazgeç</button>
    </>
  )
}
