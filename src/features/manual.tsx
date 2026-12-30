import { useState } from 'react'
import { parseSpec, type AppSpec } from '../core/spec'
import { back, Icon } from '../ui/kit'
import { t } from '../core/i18n'

interface Row {
  label: string
  type: 'text' | 'number'
}

/** Build a tool without AI: name it and list the fields. */
export function Manual({ onSpec }: { onSpec: (spec: AppSpec) => void }) {
  const [title, setTitle] = useState('')
  const [rows, setRows] = useState<Row[]>([{ label: '', type: 'text' }])
  const [error, setError] = useState<string | null>(null)

  const edit = (index: number, patch: Partial<Row>) => setRows(rows.map((r, i) => (i === index ? { ...r, ...patch } : r)))
  const submit = () => {
    const result = parseSpec({
      schemaVersion: 1, title, mode: 'records', theme: 'midnight',
      fields: rows.map((r, i) => ({ id: `alan_${i + 1}`, type: r.type, label: r.label, required: i === 0 })),
    })
    if (result.ok) onSpec(result.spec)
    else setError(t('Araç adı ve her alanın adı dolu olmalı.', 'The tool and every field need a name.'))
  }

  return (
    <>
      <header className="bar">
        <button className="btn ghost icon" onClick={back} aria-label={t('Geri', 'Back')}><Icon name="back" /></button>
        <h2 className="grow">{t('Elle kur', 'Build by hand')}</h2>
      </header>
      <label className="field">{t('Aracın adı', 'Tool name')}<input className="input title" maxLength={48} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      {rows.map((row, i) => (
        <div key={i} className="bar">
          <input className="input grow" maxLength={36} placeholder={t(`${i + 1}. alanın adı`, `Field ${i + 1} name`)} aria-label={t(`${i + 1}. alanın adı`, `Field ${i + 1} name`)} value={row.label} onChange={(e) => edit(i, { label: e.target.value })} />
          <select className="input" style={{ width: 'auto' }} aria-label={t('Alan türü', 'Field type')} value={row.type} onChange={(e) => edit(i, { type: e.target.value as Row['type'] })}>
            <option value="text">{t('Metin', 'Text')}</option>
            <option value="number">{t('Sayı', 'Number')}</option>
          </select>
          {rows.length > 1 && <button className="btn ghost icon" aria-label={t('Alanı kaldır', 'Remove field')} onClick={() => setRows(rows.filter((_, x) => x !== i))}><Icon name="close" size={18} /></button>}
        </div>
      ))}
      <button className="btn" disabled={rows.length >= 8} onClick={() => setRows([...rows, { label: '', type: 'number' }])}><Icon name="plus" size={18} />{t('Alan ekle', 'Add field')}</button>
      <p className="hint">{t('En fazla 8 alan. Hesap gerekirse kaydettikten sonra ekle: araç menüsündeki Örnekle öğret, iki sayı alanından yapay zekâsız hesap kurar.', 'Up to 8 fields. Need a calculation? Add it after saving: Teach by example in the tool menu builds one from two number fields, without AI.')}</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="dock"><div><button className="btn primary" onClick={submit}>{t('Taslağı gör', 'See the draft')}</button></div></div>
    </>
  )
}
