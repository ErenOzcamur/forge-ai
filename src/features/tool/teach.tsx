import { Fragment, useEffect, useRef, useState } from 'react'
import { parseField } from '../../core/engine'
import { compile } from '../../core/formula'
import { readable, setComputed, validateEdit } from '../../core/parts'
import type { AppSpec, Field } from '../../core/spec'
import { teachWeights, type TeachResult } from '../../core/teach'
import { Icon, Sheet, show } from '../../ui/kit'
import { t, typed } from '../../core/i18n'

const MAX_EXAMPLES = 8
// AppSpec v1 allows three computed values; a full tool can only update one of them.
const MAX_COMPUTED = 3
const NEW = ''
const percent = (n: number) => t(`%${n}`, `${n}%`)
const COLUMNS = ['a', 'b', 'expected'] as const
type Column = (typeof COLUMNS)[number]
type Draft = Record<Column, string>
const BLANK: Draft = { a: '', b: '', expected: '' }
const EXPECTED: Field = { id: 'expected', type: 'number', label: t('Beklenen sonuç', 'Expected result'), required: true, hidden: false }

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
  const invalid = read.flatMap((row, i) => row.errors.map((error) => t(`${i + 1}. örnek: ${error}`, `Example ${i + 1}: ${error}`)))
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
    <Sheet title={t('Örnekle öğret', 'Teach by example')} onClose={onClose}>
      <p className="muted">{t('İki alan seç, birkaç örnek için beklediğin sonucu yaz. Kural bu örneklerden bulunur.', 'Pick two fields and type the result you expect for a few examples. The rule is worked out from them.')}</p>
      <div className="grid">
        {(['a', 'b'] as const).map((side, i) => (
          <label key={side} className="field">{t(`${i + 1}. alan`, `Field ${i + 1}`)}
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
                className="input" inputMode="decimal" aria-label={t(`${i + 1}. örnek ${fields[column].label}`, `Example ${i + 1} ${fields[column].label}`)}
                aria-invalid={Boolean(read[i]!.cells[c]!.error) || conflicts.has(i)} value={row[column]} onChange={(e) => edit(i, column, e.target.value)} />
            ))}
            {rows.length > 1
              ? <button className="btn ghost icon" aria-label={t(`${i + 1}. örneği sil`, `Delete example ${i + 1}`)} onClick={() => setRows(rows.filter((_, x) => x !== i))}><Icon name="close" size={18} /></button>
              : <span />}
          </Fragment>
        ))}
      </div>
      <button className="btn" disabled={isFull} onClick={() => add(BLANK)}><Icon name="plus" size={18} />{t('Örnek ekle', 'Add example')}</button>

      <div className="stack" aria-live="polite">
        {invalid.map((line) => <p key={line} className="error">{line}</p>)}
        {!invalid.length && partial.length > 0 && <p className="muted">{t(`${partial.join(', ')}. örnek eksik: iki değer ve beklenen sonuç gerekli.`, `Incomplete: example ${partial.join(', ')}. Each needs two values and the expected result.`)}</p>}
        {!invalid.length && !partial.length && !complete.length && <p className="muted">{t('Henüz örnek yok. İlk satıra iki değeri ve beklediğin sonucu yaz.', 'No examples yet. Type two values and the result you expect in the first row.')}</p>}

        {result?.kind === 'unique' && (
          <>
            <div className="result">
              <p>{t('Bu örneklere uyan tek kural', 'The only rule that fits these examples')}</p>
              <p className="figure">{percent(result.weights.a)} · {percent(result.weights.b)}</p>
              <p>{fields.a.label} {percent(result.weights.a)} + {fields.b.label} {percent(result.weights.b)}</p>
              <p className="mono muted">{readable(spec, result.formula)}</p>
            </div>
            <label className="field">{t('Nereye yazılsın?', 'Where should it go?')}
              <select className="input" value={targetId} onChange={(e) => setTarget(e.target.value)}>
                {canAdd && <option value={NEW}>{t('Yeni hesap olarak ekle', 'Add as a new calculation')}</option>}
                {spec.computed.map((c) => <option key={c.id} value={c.id}>{t(`“${c.label}” hesabını güncelle`, `Update “${c.label}”`)}</option>)}
              </select>
            </label>
            {targetId === NEW && (
              <label className="field">{t('Yeni hesabın adı', 'Name of the new calculation')}
                <input className="input" maxLength={36} value={name} onChange={(e) => setName(e.target.value)} />
              </label>
            )}
          </>
        )}
        {result?.kind === 'ambiguous' && (
          <div className="card">
            <p>{t('Bu örnekler tek bir kuralı göstermiyor:', 'These examples do not settle on one rule:')} <b>{result.candidates.length}</b> {t('farklı ağırlık uyuyor.', 'different weightings fit.')}</p>
            {result.question ? (
              <>
                <p>{t('', 'What should the result be for ')}<b>{fields.a.label} {show(result.question.a)}, {fields.b.label} {show(result.question.b)}</b>{t(' olursa sonuç ne olmalı?', '?')}</p>
                <button className="btn" disabled={isFull} onClick={() => add({ a: typed(result.question!.a), b: typed(result.question!.b), expected: '' })}>
                  <Icon name="plus" size={18} />{t('Bu soruyu örnek olarak ekle', 'Add this question as an example')}
                </button>
              </>
            ) : <p className="muted">{t('Bu alanların sınırları ayırt edici bir örneğe izin vermiyor.', 'The limits of these fields leave no example that would tell them apart.')}</p>}
          </div>
        )}
        {result?.kind === 'none' && (
          <div className="card">
            <p className="error">{t('Bu örnekler tek bir kuralla açıklanamıyor. Çelişen örnekler:', 'No single rule explains these examples. Conflicting examples:')} {[...conflicts].map((i) => i + 1).join(', ')}.</p>
            <p className="muted">{t('Yazdığın değerler değiştirilmedi. İşaretli örneklerden birini düzelt ya da sil.', 'What you typed was not changed. Correct or delete one of the marked examples.')}</p>
          </div>
        )}
      </div>

      {problem && <p className="error" role="alert">{problem}</p>}
      <button className="btn primary" disabled={!canReview} onClick={review}>{t('Değişikliği incele', 'Review the change')}</button>
      <p className="hint">{t('Örnekler kayıt olarak saklanmaz; kural bu cihazda, yapay zekâ olmadan bulunur.', 'Examples are not saved as records; the rule is found on this device, without AI.')}</p>
    </Sheet>
  )
}
