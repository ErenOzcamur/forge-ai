import { memo } from 'react'
import type { Row } from '../../core/engine'
import { getInsights } from '../../core/insights'
import type { AppSpec } from '../../core/spec'
import { show } from '../../ui/kit'
import '../../ui/insights.css'
import { t } from '../../core/i18n'

export const Insights = memo(function Insights({ spec, rows }: { spec: AppSpec; rows: readonly Row[] }) {
  const result = getInsights(spec, rows)
  if (!result) return null
  const { distribution, chart } = result

  return (
    <section className="card insights" aria-label={t('Kayıt analizi', 'Record insights')}>
      {distribution.length > 0 && (
        <div>
          <h2>{t('Durum dağılımı', 'Status breakdown')}</h2>
          <div className="insights-strip" aria-hidden="true">
            {distribution.map((group, index) => (
              <span key={index} style={{ flex: group.count, background: 'var(--' + group.tone + ')' }} />
            ))}
          </div>
          <ul className="insights-key">
            {distribution.map(({ label, tone, count }, index) => (
              <li key={index}>
                <span aria-hidden="true" style={{ background: 'var(--' + tone + ')' }} />
                {label} <b className="mono">{count}</b>
              </li>
            ))}
          </ul>
        </div>
      )}
      {chart && (
        <div>
          <h2>{chart.label}</h2>
          <ul className="insights-bars" aria-label={chart.label} tabIndex={chart.bars.length > 5 ? 0 : undefined}>
            {chart.bars.map(({ id, label, value, width }) => (
              <li key={id}>
                <span className="insights-name">{label}</span>
                <span className="insights-track" aria-hidden="true">
                  <span style={{ left: chart.zero + '%' }} />
                  <b style={{ left: (value !== null && value < 0 ? chart.zero - width : chart.zero) + '%', width: width + '%' }} />
                </span>
                <span className="mono">{value === null ? t('Veri yok', 'No data') : show(value)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
})
