import { Fragment, useEffect, useRef, useState } from 'react'
import { parseField } from '../../core/engine'
import { compile } from '../../core/formula'
import { setComputed, validateEdit } from '../../core/parts'
import type { AppSpec, Field } from '../../core/spec'
import { teachWeights, type TeachResult } from '../../core/teach'
import { Icon, Sheet, show } from '../../ui/kit'

const MAX_EXAMPLES = 8
// AppSpec v1 allows three computed values; a full tool can only update one of them.
const MAX_COMPUTED = 3
const NEW = ''
const COLUMNS = ['a', 'b', 'expected'] as const
type Column = (typeof COLUMNS)[number]
type Draft = Record<Column, string>
const BLANK: Draft = { a: '', b: '', expected: '' }
const EXPECTED: Field = { id: 'expected', type: 'number', label: 'Beklenen sonuç', required: true, hidden: false }

interface TeachProps {
  spec: AppSpec
  onReview: (next: AppSpec) => void
  onClose: () => void
}

/** Teach by Example: the rule is found from the user's own rows. The rows live only in this sheet. */
export function TeachSheet({ spec, onReview, onClose }: TeachProps) {
  const numbers = spec.fields.filter((f) => f.type === 'number' && !f.hidden)
  const [[aId, bId], setPair] = useState([numbers[0]!.id, numbers[1]!.id])
  const [rows, setRows] = useState<Draft[]>([BLANK])
  const [target, setTarget] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const lastExpected = useRef<HTMLInputElement>(null)
  const shouldFocus = useRef(false)
  useEffect(() => {
    if (shouldFocus.current) lastExpected.current?.focus()
    shouldFocus.current = false
  }, [rows.length])

  const fields: Record<Column, Field> = {
    a: { ...numbers.find((f) => f.id === aId)!, required: true },
    b: { ...numbers.find((f) => f.id === bId)!, required: true },
    expected: EXPECTED,
  }
  // Choosing the field the other side already holds swaps them: the two must differ.
  const pick = (side: 'a' | 'b', id: string) =>
    setPair(side === 'a' ? [id, id === bId ? aId : bId] : [id === aId ? bId : aId, id])
  const edit = (index: number, column: Column, value: string) => {
    setProblem(null)
    setRows(rows.map((row, i) => (i === index ? { ...row, [column]: value } : row)))
  }

  const read = rows.map((row) => {
    const cells = COLUMNS.map((column) => (row[column].trim() ? parseField(fields[column], row[column]) : {}))
    const filled = cells.filter((cell) => cell.value !== undefined || cell.error).length
    const errors = cells.flatMap((cell) => (cell.error ? [cell.error] : []))
    const [a, b, expected] = cells.map((cell) => cell.value)
    const example = typeof a === 'number' && typeof b === 'number' && typeof expected === 'number' ? { a, b, expected } : null
    return { cells, errors, example, isPartial: filled > 0 && !example && errors.length === 0 }
  })
  const invalid = read.flatMap((row, i) => row.errors.map((error) => `${i + 1}. örnek: ${error}`))
  const partial = read.flatMap((row, i) => (row.isPartial ? [i + 1] : []))
  const complete = read.flatMap((row, i) => (row.example ? [{ index: i, example: row.example }] : []))
  const result: TeachResult | null = invalid.length || partial.length || !complete.length
    ? null
    : teachWeights(spec, aId, bId, complete.map((row) => row.example))
  const conflicts = new Set(result?.kind === 'none' ? result.conflicts.map((i) => complete[i]!.index) : [])

  const isFull = rows.length >= MAX_EXAMPLES
  const add = (row: Draft) => {
    shouldFocus.current = row !== BLANK
    setRows([...rows, row])
  }

  const canAdd = spec.computed.length < MAX_COMPUTED
  const sameFields = spec.computed.find((c) => {
    const { refs } = compile(c.formula)
    return refs.length === 2 && refs.includes(aId) && refs.includes(bId)
  })
  const targetId = target ?? sameFields?.id ?? (canAdd ? NEW : spec.computed[0]!.id)
  const canReview = result?.kind === 'unique' && (targetId !== NEW || name.trim().length > 0)
  const review = () => {
    if (result?.kind !== 'unique') return
    const checked = validateEdit(spec, setComputed(spec, targetId === NEW ? { label: name.trim() } : { id: targetId }, result.formula))
    if (checked.ok) onReview(checked.spec)
    else setProblem(checked.errors.join('. '))
  }

  return (
    <Sheet title="Örnekle öğret" onClose={onClose}>
      <p className="muted">İki alan seç, birkaç örnek için beklediğin sonucu yaz. Kural bu örneklerden bulunur.</p>
      <div className="grid">
        {(['a', 'b'] as const).map((side, i) => (
          <label key={side} className="field">{i + 1}. alan
            <select className="input" value={side === 'a' ? aId : bId} onChange={(e) => pick(side, e.target.value)}>
              {numbers.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
            </select>
          </label>
        ))}
      </div>

      <div className="examples">
        {COLUMNS.map((column) => <span key={column} className="mono">{fields[column].label}</span>)}
        <span />
        {rows.map((row, i) => (
          <Fragment key={i}>
            {COLUMNS.map((column, c) => (
              <input key={column} ref={column === 'expected' && i === rows.length - 1 ? lastExpected : undefined}
                className="input" inputMode="decimal" aria-label={`${i + 1}. örnek ${fields[column].label}`}
                aria-invalid={Boolean(read[i]!.cells[c]!.error) || conflicts.has(i)} value={row[column]} onChange={(e) => edit(i, column, e.target.value)} />
            ))}
            {rows.length > 1
              ? <button className="btn ghost icon" aria-label={`${i + 1}. örneği sil`} onClick={() => setRows(rows.filter((_, x) => x !== i))}><Icon name="close" size={18} /></button>
              : <span />}
          </Fragment>
        ))}
      </div>
      <button className="btn" disabled={isFull} onClick={() => add(BLANK)}><Icon name="plus" size={18} />Örnek ekle</button>

      <div className="stack" aria-live="polite">
        {invalid.map((line) => <p key={line} className="error">{line}</p>)}
        {!invalid.length && partial.length > 0 && <p className="muted">{partial.join(', ')}. örnek eksik: iki değer ve beklenen sonuç gerekli.</p>}
        {!invalid.length && !partial.length && !complete.length && <p className="muted">Henüz örnek yok. İlk satıra iki değeri ve beklediğin sonucu yaz.</p>}

        {result?.kind === 'unique' && (
          <>
            <div className="result">
              <p>Bu örneklere uyan tek kural</p>
              <p className="figure">%{result.weights.a} · %{result.weights.b}</p>
              <p>{fields.a.label} %{result.weights.a} + {fields.b.label} %{result.weights.b}</p>
              <p className="mono muted">{result.formula}</p>
            </div>
            <label className="field">Nereye yazılsın?
              <select className="input" value={targetId} onChange={(e) => setTarget(e.target.value)}>
                {canAdd && <option value={NEW}>Yeni hesap olarak ekle</option>}
                {spec.computed.map((c) => <option key={c.id} value={c.id}>“{c.label}” hesabını güncelle</option>)}
              </select>
            </label>
            {targetId === NEW && (
              <label className="field">Yeni hesabın adı
                <input className="input" maxLength={36} value={name} onChange={(e) => setName(e.target.value)} />
              </label>
            )}
          </>
        )}
        {result?.kind === 'ambiguous' && (
          <div className="card">
            <p>Bu örnekler tek bir kuralı göstermiyor: <b>{result.candidates.length}</b> farklı ağırlık uyuyor.</p>
            {result.question ? (
              <>
                <p><b>{fields.a.label} {show(result.question.a)}, {fields.b.label} {show(result.question.b)}</b> olursa sonuç ne olmalı?</p>
                <button className="btn" disabled={isFull} onClick={() => add({ a: String(result.question!.a).replace('.', ','), b: String(result.question!.b).replace('.', ','), expected: '' })}>
                  <Icon name="plus" size={18} />Bu soruyu örnek olarak ekle
                </button>
              </>
            ) : <p className="muted">Bu alanların sınırları ayırt edici bir örneğe izin vermiyor.</p>}
          </div>
        )}
        {result?.kind === 'none' && (
          <div className="card">
            <p className="error">Bu örnekler tek bir kuralla açıklanamıyor. Çelişen örnekler: {[...conflicts].map((i) => i + 1).join(', ')}.</p>
            <p className="muted">Yazdığın değerler değiştirilmedi. İşaretli örneklerden birini düzelt ya da sil.</p>
          </div>
        )}
      </div>

      {problem && <p className="error" role="alert">{problem}</p>}
      <button className="btn primary" disabled={!canReview} onClick={review}>Değişikliği incele</button>
      <p className="hint">Örnekler kayıt olarak saklanmaz; kural bu cihazda, yapay zekâ olmadan bulunur.</p>
    </Sheet>
  )
}
