import { Fragment, useState, type CSSProperties, type ReactNode } from 'react'
import { evaluateRecord } from '../core/engine'
import type { AppSpec } from '../core/spec'
import type { Repo, Source } from '../data/repo'
import { back, go, Icon, message, show, swap, type IconName } from '../ui/kit'
import { Specimen } from './templates'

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

interface Part {
  key: string
  icon: IconName
  body: ReactNode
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
      swap(`tool/${draft.id}`)
    } catch (failure) {
      setError(message(failure))
      setSaving(false)
    }
  }
  const invalid = !spec.title.trim() || spec.fields.some((f) => !f.label.trim())

  const groups: { name: string; parts: Part[] }[] = [
    {
      name: 'Alanlar',
      parts: spec.fields.map((field) => ({
        key: field.id,
        icon: field.type === 'number' ? 'number' : 'text',
        body: (
          <label className="field">{field.type === 'number' ? 'Sayı alanı' : 'Metin alanı'}{field.min !== undefined && ` · ${field.max === undefined ? `en az ${field.min}` : `${field.min}–${field.max}`}`}
            <input className="input" maxLength={36} value={field.label}
              onChange={(e) => rename({ fields: spec.fields.map((f) => (f.id === field.id ? { ...f, label: e.target.value } : f)) })} />
          </label>
        ),
      })),
    },
    { name: 'Hesaplar', parts: spec.computed.map((c) => ({ key: c.id, icon: 'formula', body: <div className="grow"><p>{c.label}</p><p className="mono">{c.formula}</p></div> })) },
    { name: 'Ayarlar', parts: spec.params.map((p) => ({ key: p.id, icon: 'sliders', body: <div className="grow"><p>{p.label}</p><p className="mono">{show(empty.values[p.id])} · {p.min}–{p.max}</p></div> })) },
    { name: 'Kurallar', parts: spec.rules.map((r) => ({ key: r.label, icon: 'tag', body: <div className="grow"><p><span className={`tag ${r.tone}`}>{r.label}</span></p><p className="mono">{r.when}</p></div> })) },
    { name: 'Özetler', parts: spec.summaries.map((s) => ({ key: s.id, icon: 'sigma', body: <p className="grow">{s.label}</p> })) },
    { name: 'Düğmeler', parts: spec.actions.map((a) => ({ key: a.id, icon: 'press', body: <p className="grow">{a.label}</p> })) },
  ]
  const parts = groups.flatMap((group) => group.parts.map((part, i) => ({ ...part, heading: i === 0 ? group.name : null })))

  return (
    <>
      <header className="bar">
        <button className="btn ghost icon" onClick={back} aria-label="Geri"><Icon name="back" /></button>
        <h2 className="grow">Taslak</h2>
      </header>
      <Specimen spec={spec} />
      <label className="field">Aracın adı
        <input className="input title" maxLength={48} value={spec.title} onChange={(e) => rename({ title: e.target.value })} />
      </label>
      {draft.uncertain.length > 0 && <p className="card">Emin olamadıklarım: {draft.uncertain.join(', ')}. Adları kontrol et.</p>}
      <div className="blueprint">
        <p className="mono measure"><span>{draft.note}</span><span>{parts.length} parça</span></p>
        <i className="ruler" aria-hidden="true" />
        {parts.map((part, i) => (
          <Fragment key={part.key}>
            {part.heading && <h3>{part.heading}</h3>}
            <div className="part" style={{ '--i': i } as CSSProperties}>
              <Icon name={part.icon} size={18} />
              {part.body}
            </div>
          </Fragment>
        ))}
      </div>
      <p className="hint">Kaydedince araç açılır ve {spec.mode === 'score' ? 'düğmeleri kullanmaya' : 'kayıt eklemeye'} başlarsın. Parçaları sonradan da değiştirebilirsin; her değişiklik yeni bir sürüm olur.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="dock">
        <div>
          <button className="btn" onClick={() => { onDone(); go('') }}>Vazgeç</button>
          <button className="btn primary" disabled={saving || invalid} onClick={save}>{saving ? 'Kaydediliyor' : 'Kaydet ve kullan'}</button>
        </div>
      </div>
    </>
  )
}
