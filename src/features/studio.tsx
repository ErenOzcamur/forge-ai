import { Fragment, useState, type CSSProperties, type ReactNode } from 'react'
import { evaluateRecord } from '../core/engine'
import { readable } from '../core/parts'
import type { AppSpec } from '../core/spec'
import type { Repo, Source } from '../data/repo'
import { back, go, Icon, message, show, swap, type IconName } from '../ui/kit'
import { Specimen } from './templates'
import { count, t } from '../core/i18n'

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
      name: t('Alanlar', 'Fields'),
      parts: spec.fields.map((field) => ({
        key: field.id,
        icon: field.type === 'number' ? 'number' : 'text',
        body: (
          <label className="field">{field.type === 'number' ? t('Sayı alanı', 'Number field') : t('Metin alanı', 'Text field')}{field.min !== undefined && ` · ${field.max === undefined ? t(`en az ${field.min}`, `at least ${field.min}`) : `${field.min}–${field.max}`}`}
            <input className="input" maxLength={36} value={field.label}
              onChange={(e) => rename({ fields: spec.fields.map((f) => (f.id === field.id ? { ...f, label: e.target.value } : f)) })} />
          </label>
        ),
      })),
    },
    { name: t('Hesaplar', 'Calculations'), parts: spec.computed.map((c) => ({ key: c.id, icon: 'formula', body: <div className="grow"><p>{c.label}</p><p className="mono">{readable(spec, c.formula)}</p></div> })) },
    { name: t('Ayarlar', 'Settings'), parts: spec.params.map((p) => ({ key: p.id, icon: 'sliders', body: <div className="grow"><p>{p.label}</p><p className="mono">{show(empty.values[p.id])} · {p.min}–{p.max}</p></div> })) },
    { name: t('Kurallar', 'Rules'), parts: spec.rules.map((r) => ({ key: r.label, icon: 'tag', body: <div className="grow"><p><span className={`tag ${r.tone}`}>{r.label}</span></p><p className="mono">{readable(spec, r.when)}</p></div> })) },
    { name: t('Özetler', 'Summaries'), parts: spec.summaries.map((s) => ({ key: s.id, icon: 'sigma', body: <p className="grow">{s.label}</p> })) },
    { name: t('Düğmeler', 'Buttons'), parts: spec.actions.map((a) => ({ key: a.id, icon: 'press', body: <p className="grow">{a.label}</p> })) },
  ]
  const parts = groups.flatMap((group) => group.parts.map((part, i) => ({ ...part, heading: i === 0 ? group.name : null })))

  return (
    <>
      <header className="bar">
        <button className="btn ghost icon" onClick={back} aria-label={t('Geri', 'Back')}><Icon name="back" /></button>
        <h2 className="grow">{t('Taslak', 'Draft')}</h2>
      </header>
      <Specimen spec={spec} />
      <label className="field">{t('Aracın adı', 'Tool name')}
        <input className="input title" maxLength={48} value={spec.title} onChange={(e) => rename({ title: e.target.value })} />
      </label>
      {draft.uncertain.length > 0 && <p className="card">{t('Emin olamadıklarım', 'Not sure about')}: {draft.uncertain.join(', ')}. {t('Adları kontrol et.', 'Check the names.')}</p>}
      <div className="blueprint">
        <p className="mono measure"><span>{draft.note}</span><span>{count(parts.length, 'parça', 'part')}</span></p>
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
      <p className="hint">{spec.mode === 'score'
        ? t('Kaydedince araç açılır ve düğmeleri kullanmaya başlarsın.', 'Once saved, the tool opens and you can use its buttons.')
        : t('Kaydedince araç açılır ve kayıt eklemeye başlarsın.', 'Once saved, the tool opens and you can add records.')} {t('Parçaları sonradan da değiştirebilirsin; her değişiklik yeni bir sürüm olur.', 'You can change its parts later too; every change becomes a new version.')}</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="dock">
        <div>
          <button className="btn" onClick={() => { onDone(); go('') }}>{t('Vazgeç', 'Discard')}</button>
          <button className="btn primary" disabled={saving || invalid} onClick={save}>{saving ? t('Kaydediliyor', 'Saving') : t('Kaydet ve kullan', 'Save and use')}</button>
        </div>
      </div>
    </>
  )
}
