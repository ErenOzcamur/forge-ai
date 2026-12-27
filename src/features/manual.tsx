import { useState } from 'react'
import { parseSpec, type AppSpec } from '../core/spec'
import { back, Icon } from '../ui/kit'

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
    else setError('Araç adı ve her alanın adı dolu olmalı.')
  }

  return (
    <>
      <header className="bar">
        <button className="btn ghost icon" onClick={back} aria-label="Geri"><Icon name="back" /></button>
        <h2 className="grow">Elle kur</h2>
      </header>
      <label className="field">Aracın adı<input className="input title" maxLength={48} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      {rows.map((row, i) => (
        <div key={i} className="bar">
          <input className="input grow" maxLength={36} placeholder={`${i + 1}. alanın adı`} aria-label={`${i + 1}. alanın adı`} value={row.label} onChange={(e) => edit(i, { label: e.target.value })} />
          <select className="input" style={{ width: 'auto' }} aria-label="Alan türü" value={row.type} onChange={(e) => edit(i, { type: e.target.value as Row['type'] })}>
            <option value="text">Metin</option>
            <option value="number">Sayı</option>
          </select>
          {rows.length > 1 && <button className="btn ghost icon" aria-label="Alanı kaldır" onClick={() => setRows(rows.filter((_, x) => x !== i))}><Icon name="close" size={18} /></button>}
        </div>
      ))}
      <button className="btn" disabled={rows.length >= 8} onClick={() => setRows([...rows, { label: '', type: 'number' }])}><Icon name="plus" size={18} />Alan ekle</button>
      <p className="hint">En fazla 8 alan. Hesap gerekirse kaydettikten sonra ekle: araç menüsündeki Örnekle öğret, iki sayı alanından yapay zekâsız hesap kurar.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="dock"><div><button className="btn primary" onClick={submit}>Taslağı gör</button></div></div>
    </>
  )
}
