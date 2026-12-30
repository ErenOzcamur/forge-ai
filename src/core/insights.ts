import { evaluateRecord, type Row } from './engine'
import type { AppSpec } from './spec'
import { t } from './i18n'

export function getInsights(spec: AppSpec, rows: readonly Row[]) {
  if (spec.mode !== 'records' || rows.length < 2) return null

  const evaluated = rows.map(row => evaluateRecord(spec, row.data))
  const distribution = spec.rules.length ? [...spec.rules, null].map(rule => ({
    label: rule?.label ?? t('Eşleşme yok', 'No match'),
    tone: rule?.tone ?? 'muted',
    count: evaluated.filter(row => row.status === rule).length,
  })).filter(group => group.count > 0) : []

  // Formulas can return booleans or null. Choose one comparable metric for the entire chart.
  const visible = spec.fields.filter(field => !field.hidden)
  const metric = [...spec.computed, ...visible.filter(field => field.type === 'number')]
    .find(field => evaluated.some(row => Number.isFinite(row.values[field.id])))
  if (!metric) return distribution.length ? { distribution, chart: null } : null

  const name = visible.find(field => field.type === 'text')
  const points = evaluated.map(({ values }, index) => {
    const value = values[metric.id]
    const label = name && values[name.id]
    return {
      id: rows[index]!.id,
      label: typeof label === 'string' && label.trim() ? label : t(`${index + 1}. kayıt`, `Record ${index + 1}`),
      value: typeof value === 'number' && Number.isFinite(value) ? value : null,
    }
  })

  // Normalize before adding the positive and negative ranges to avoid overflow.
  const low = points.reduce((min, p) => Math.min(min, p.value ?? 0), 0)
  const high = points.reduce((max, p) => Math.max(max, p.value ?? 0), 0)
  const scale = Math.max(-low, high) || 1
  const span = high / scale - low / scale || 1
  const zero = (0 - low) / scale / span * 100
  const bars = points.map(point => ({
    ...point,
    width: Math.abs(point.value ?? 0) / scale / span * 100,
  }))
  return { distribution, chart: { label: metric.label, zero, bars } }
}
