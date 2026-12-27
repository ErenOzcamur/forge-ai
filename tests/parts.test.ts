import { describe, expect, test } from 'vitest'
import { evaluateRecord } from '../src/core/engine'
import { dependents, findPart, listParts, partPrompt, removePart, renamePart, setComputed, toggleHidden, validateEdit } from '../src/core/parts'
import { parseSpec, type AppSpec } from '../src/core/spec'

const make = (patch: object = {}): AppSpec => {
  const result = parseSpec({
    schemaVersion: 1,
    title: 'Ders',
    mode: 'records',
    theme: 'paper',
    fields: [
      { id: 'student', type: 'text', label: 'Öğrenci', required: true },
      { id: 'mid', type: 'number', label: 'Vize', min: 0, max: 100 },
      { id: 'final', type: 'number', label: 'Final', min: 0, max: 100 },
    ],
    params: [{ id: 'limit', label: 'Sınır', value: 60, min: 0, max: 100 }],
    computed: [
      { id: 'grade', label: 'Başarı notu', formula: 'mid*0.4 + final*0.6' },
      { id: 'bonus', label: 'Bonuslu', formula: 'grade + 5' },
    ],
    rules: [
      { when: 'grade < limit', label: 'Kaldı', tone: 'bad' },
      { when: 'grade >= limit', label: 'Geçti', tone: 'good' },
    ],
    summaries: [{ id: 'avg', agg: 'avg', of: 'grade', label: 'Ortalama' }],
    actions: [{ id: 'reset', label: 'Sıfırla', steps: [{ op: 'set', field: 'mid', value: 0 }] }],
    ...patch,
  })
  if (!result.ok) throw new Error(result.errors.join())
  return result.spec
}
const spec = make()

describe('listParts', () => {
  test('names every field, computed, summary, rule and button; settings are not parts', () => {
    expect(listParts(spec).map((p) => `${p.kindName} ${p.label}`)).toEqual([
      'Alan Öğrenci', 'Alan Vize', 'Alan Final', 'Hesap Başarı notu', 'Hesap Bonuslu', 'Özet Ortalama', 'Kural Kaldı', 'Kural Geçti', 'Düğme Sıfırla',
    ])
  })

  test('describes a part in words a person and a model can both read', () => {
    expect(findPart(spec, { kind: 'field', id: 'mid' })?.detail).toBe('sayı, 0–100')
    expect(findPart(spec, { kind: 'summary', id: 'avg' })?.detail).toBe('ortalama: Başarı notu')
    expect(findPart(spec, { kind: 'rule', id: 'Geçti' })?.detail).toBe('grade >= limit')
    expect(findPart(spec, { kind: 'action', id: 'reset' })?.detail).toBe('Vize = 0')
    expect(findPart(spec, { kind: 'computed', id: 'nope' })).toBeNull()
  })
})

describe('renamePart', () => {
  test('changes only the label of the chosen part and leaves the original untouched', () => {
    const next = renamePart(spec, { kind: 'computed', id: 'grade' }, 'Not')
    expect(next.computed.map((c) => c.label)).toEqual(['Not', 'Bonuslu'])
    expect(next.computed[0]!.formula).toBe('mid*0.4 + final*0.6')
    expect(spec.computed[0]!.label).toBe('Başarı notu')
    expect(validateEdit(spec, next).ok).toBe(true)
  })

  test('a rule is found by its label', () => {
    const next = renamePart(spec, { kind: 'rule', id: 'Kaldı' }, 'Başarısız')
    expect(next.rules.map((r) => r.label)).toEqual(['Başarısız', 'Geçti'])
  })

  test('an empty, too long or duplicate rule name is refused', () => {
    expect(validateEdit(spec, renamePart(spec, { kind: 'field', id: 'mid' }, '  ')).ok).toBe(false)
    expect(validateEdit(spec, renamePart(spec, { kind: 'field', id: 'mid' }, 'x'.repeat(37))).ok).toBe(false)
    const twin = validateEdit(spec, renamePart(spec, { kind: 'rule', id: 'Kaldı' }, 'Geçti'))
    expect(twin).toEqual({ ok: false, errors: ['Aynı adda iki kural olamaz: Geçti'] })
  })
})

describe('toggleHidden', () => {
  test('hides and shows a field; stored values stay readable', () => {
    const hidden = toggleHidden(spec, 'final')
    expect(hidden.fields.find((f) => f.id === 'final')!.hidden).toBe(true)
    expect(validateEdit(spec, hidden).ok).toBe(true)
    expect(evaluateRecord(hidden, { mid: 50, final: 100 }).values.grade).toBe(80)
    expect(toggleHidden(hidden, 'final')).toEqual(spec)
  })

  test('the last visible field cannot be hidden', () => {
    const one = make({ fields: [{ id: 'mid', type: 'number', label: 'Vize' }], computed: [], rules: [], summaries: [], actions: [] })
    expect(validateEdit(one, toggleHidden(one, 'mid'))).toEqual({ ok: false, errors: ['En az bir alan görünür kalmalı'] })
  })
})

describe('removePart', () => {
  test('lists what reads a computed field', () => {
    expect(dependents(spec, { kind: 'computed', id: 'grade' })).toEqual(['Bonuslu', 'Kaldı', 'Geçti', 'Ortalama'])
    expect(dependents(spec, { kind: 'computed', id: 'bonus' })).toEqual([])
    expect(dependents(spec, { kind: 'summary', id: 'avg' })).toEqual([])
    expect(dependents(spec, { kind: 'rule', id: 'Kaldı' })).toEqual([])
  })

  test('removes a computed field, a summary or a rule nothing depends on', () => {
    expect(removePart(spec, { kind: 'computed', id: 'bonus' }).computed.map((c) => c.id)).toEqual(['grade'])
    expect(removePart(spec, { kind: 'summary', id: 'avg' }).summaries).toEqual([])
    expect(removePart(spec, { kind: 'rule', id: 'Kaldı' }).rules.map((r) => r.label)).toEqual(['Geçti'])
    expect(validateEdit(spec, removePart(spec, { kind: 'computed', id: 'bonus' })).ok).toBe(true)
  })

  test('removing something still in use fails validation instead of breaking the tool', () => {
    expect(validateEdit(spec, removePart(spec, { kind: 'computed', id: 'grade' })).ok).toBe(false)
  })

  test('a field is never removed', () => {
    expect(validateEdit(spec, removePart(spec, { kind: 'field', id: 'mid' })).ok).toBe(false)
  })
})

describe('setComputed', () => {
  test('updates the formula of an existing computed field', () => {
    const next = setComputed(spec, { id: 'grade' }, 'mid*0.3 + final*0.7')
    expect(next.computed[0]).toEqual({ id: 'grade', label: 'Başarı notu', formula: 'mid*0.3 + final*0.7' })
    expect(validateEdit(spec, next).ok).toBe(true)
  })

  test('adds a new computed field with a valid, unused id made from its name', () => {
    const next = setComputed(spec, { label: 'Ödev Şartı' }, 'mid*0.5 + final*0.5')
    expect(next.computed.at(-1)).toEqual({ id: 'odev_sarti', label: 'Ödev Şartı', formula: 'mid*0.5 + final*0.5' })
    expect(validateEdit(spec, next).ok).toBe(true)
  })

  test('avoids taken and reserved ids, and names that have no latin letters', () => {
    const id = (label: string) => setComputed(spec, { label }, 'mid').computed.at(-1)!.id
    expect(id('Final')).toBe('final_2')
    expect(id('Max')).toBe('max_2')
    expect(id('123 %')).toBe('hesap')
  })

  test('a fourth computed field is refused by validation', () => {
    const three = setComputed(spec, { label: 'Üç' }, 'mid')
    expect(validateEdit(three, setComputed(three, { label: 'Dört' }, 'mid')).ok).toBe(false)
  })
})

describe('partPrompt', () => {
  test('names the part so the model edits only it', () => {
    const prompt = partPrompt(findPart(spec, { kind: 'computed', id: 'grade' })!, 'yuvarla')
    expect(prompt).toBe('Yalnız şu parçayı değiştir: Hesap "Başarı notu" (kimlik: grade; mid*0.4 + final*0.6). Başka parçaya dokunma.\nyuvarla')
  })

  test('a rule has no id, only its label', () => {
    expect(partPrompt(findPart(spec, { kind: 'rule', id: 'Geçti' })!, 'yeşil yap')).toContain('Kural "Geçti" (grade >= limit)')
  })
})
