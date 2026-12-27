import { expect, test } from 'vitest'
import { getInsights } from '../src/core/insights'
import type { AppSpec } from '../src/core/spec'

const spec: AppSpec = {
  schemaVersion: 1, title: 'Test', mode: 'records', theme: 'paper',
  fields: [
    { id: 'ad', label: 'Ad', type: 'text', hidden: false, required: false },
    { id: 'sayi', label: 'Sayı', type: 'number', hidden: false, required: false },
  ],
  params: [{ id: 'hedef', label: 'Hedef', value: 10, min: 0, max: 100 }],
  computed: [
    { id: 'yeterli', label: 'Yeterli', formula: 'sayi >= hedef' },
    { id: 'fark', label: 'Fark', formula: 'sayi - hedef' },
  ],
  rules: [
    { when: 'fark > 0', label: 'Üstünde', tone: 'good' },
    { when: 'fark >= 0', label: 'Ulaştı', tone: 'warn' },
  ],
  summaries: [], actions: [],
}
const rows = [
  { id: 'a', data: { ad: 'Bir', sayi: 15 } },
  { id: 'b', data: { ad: 'İki', sayi: 5 } },
  { id: 'c', data: { sayi: 10 } },
  { id: 'd', data: {} },
] as const

test('no panel for score tools, fewer than two rows or no usable data', () => {
  expect(getInsights({ ...spec, mode: 'score' }, rows)).toBeNull()
  expect(getInsights(spec, [])).toBeNull()
  expect(getInsights(spec, rows.slice(0, 1))).toBeNull()
  expect(getInsights({ ...spec, rules: [], computed: [], fields: spec.fields.slice(0, 1) }, rows)).toBeNull()
})

test('counts only the first matching rule and includes unmatched rows', () => {
  expect(getInsights(spec, rows)?.distribution).toEqual([
    { label: 'Üstünde', tone: 'good', count: 1 },
    { label: 'Ulaştı', tone: 'warn', count: 1 },
    { label: 'Eşleşme yok', tone: 'muted', count: 2 },
  ])
})

test('skips boolean results, keeps row order, distinguishes missing values and zero', () => {
  expect(getInsights(spec, rows)?.chart).toEqual({
    label: 'Fark', zero: 50,
    bars: [
      { id: 'a', label: 'Bir', value: 5, width: 50 },
      { id: 'b', label: 'İki', value: -5, width: 50 },
      { id: 'c', label: '3. kayıt', value: 0, width: 0 },
      { id: 'd', label: '4. kayıt', value: null, width: 0 },
    ],
  })
})

test('falls back to visible numbers when all calculations are missing', () => {
  const result = getInsights({ ...spec, rules: [], computed: [{ id: 'x', label: 'X', formula: 'sayi / 0' }] }, rows)
  expect(result?.distribution).toEqual([])
  expect(result?.chart).toMatchObject({ label: 'Sayı', zero: 0 })
  expect(result?.chart?.bars[0]?.width).toBe(100)
})

test('hidden fields do not leak into chart labels or metrics', () => {
  const hidden = spec.fields.map(f => ({ ...f, hidden: true }))
  expect(getInsights({ ...spec, fields: hidden }, rows)?.chart?.bars[0]?.label).toBe('1. kayıt')
  const rules = [{ when: 'sayi > 0', label: 'Pozitif', tone: 'good' as const }]
  expect(getInsights({ ...spec, fields: hidden, computed: [], rules }, rows)?.chart).toBeNull()
})

test('handles all-zero, negative and extreme ranges without invalid widths', () => {
  const chart = (...values: number[]) => getInsights({ ...spec, computed: [], rules: [] },
    values.map((sayi, i) => ({ id: String(i), data: { sayi } })))?.chart
  expect(chart(0, 0)?.bars.map(b => b.width)).toEqual([0, 0])
  expect(chart(-2, -4)?.zero).toBe(100)
  expect(chart(-2, -4)?.bars.map(b => b.width)).toEqual([50, 100])
  expect(chart(-Number.MAX_VALUE, Number.MAX_VALUE)?.bars.map(b => b.width)).toEqual([50, 50])
})
