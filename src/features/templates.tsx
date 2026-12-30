import { useState } from 'react'
import { counterStep, countersOf, withCounterKeys } from '../core/engine'
import type { AppSpec } from '../core/spec'
import { TEMPLATES, type Template } from '../data/templates'
import { back, go, Icon, show } from '../ui/kit'
import { count, t } from '../core/i18n'

const MAX_CHIPS = 4
const MAX_MARKS = 4

/** What a tool is made of, counted from its definition. */
export function partsLine(spec: AppSpec): string {
  const some = (n: number, tr: string, en: string) => (n > 0 ? [count(n, tr, en)] : [])
  const fields = spec.fields.filter((f) => !f.hidden).length
  const parts = spec.mode === 'score'
    ? [...some(fields, 'sayaç', 'counter'), ...some(spec.actions.length, 'düğme', 'button')]
    : [...some(fields, 'alan', 'field'), ...some(spec.computed.length, 'hesap', 'calculation'), ...some(spec.rules.length, 'kural', 'rule')]
  return parts.join(' · ')
}

const more = (total: number, shown: number) => (total > shown ? <span className="chip mono">+{total - shown}</span> : null)

/** A scoreboard as it opens: every counter at its starting value, over the keys that step it. Read, not pressed. */
function Board({ spec }: { spec: AppSpec }) {
  const { actions } = withCounterKeys(spec)
  const others = actions.filter((a) => !counterStep(a))
  return (
    <>
      <span className="counters">
        {countersOf(spec).map((f) => (
          <span key={f.id} className="counter">
            <span className="muted">{f.label}</span>
            <span className="figure">{show(f.min ?? 0)}</span>
            <span className="chips">
              {actions.filter((a) => counterStep(a)?.field === f.id).map((a) => {
                const { by } = counterStep(a)!
                return <span key={a.id} className={by > 0 ? 'chip step hot' : 'chip step'}>{by > 0 ? '+' : '−'}{show(Math.abs(by))}</span>
              })}
            </span>
          </span>
        ))}
      </span>
      {others.length > 0 && <span className="chips">{others.map((a) => <span key={a.id} className="chip key">{a.label}</span>)}</span>}
    </>
  )
}

interface BodyProps {
  spec: AppSpec
  tag: string
  blurb?: string
  /** Draw a scoreboard as its counters instead of naming them. */
  board?: boolean
}

function TemplateBody({ spec, tag, blurb, board = false }: BodyProps) {
  const fields = spec.fields.filter((f) => !f.hidden)
  return (
    <>
      <span className="tcard-head">
        <span className="tcard-title">{spec.title}</span>
        <span className="tag">{tag}</span>
      </span>
      {blurb && <span className="tcard-blurb">{blurb}</span>}
      {board && spec.mode === 'score' ? <Board spec={spec} /> : (
        <>
          <span className="chips">
            {fields.slice(0, MAX_CHIPS).map((f) => (
              <span key={f.id} className="chip"><Icon name={f.type === 'number' ? 'number' : 'text'} size={12} />{f.label}</span>
            ))}
            {more(fields.length, MAX_CHIPS)}
          </span>
          {/* A record tool is known by its statuses, a score tool by its buttons. */}
          <span className="chips">
            {spec.mode === 'score'
              ? spec.actions.slice(0, MAX_MARKS).map((a) => <span key={a.id} className="chip key">{a.label}</span>)
              : spec.rules.slice(0, MAX_MARKS).map((r) => <span key={r.label} className={`tag ${r.tone}`}>{r.label}</span>)}
            {more(spec.mode === 'score' ? spec.actions.length : spec.rules.length, MAX_MARKS)}
          </span>
        </>
      )}
      <span className="mono tcard-foot">
        <span>{partsLine(spec)}</span>
        <Icon name={spec.mode === 'score' ? 'score' : 'rows'} size={14} />
      </span>
    </>
  )
}

interface CardProps {
  template: Template
  /** Without it the card is a specimen, not a button. */
  onPick?: (template: Template) => void
  label?: string
}

/** A template drawn in its own theme, with the parts it really has. */
export function TemplateCard({ template, onPick, label }: CardProps) {
  const className = `tcard theme-${template.spec.theme}`
  const body = <TemplateBody spec={template.spec} tag={template.category} blurb={template.blurb} />
  return onPick
    ? <button className={className} aria-label={label} onClick={() => onPick(template)}>{body}</button>
    : <div className={className}>{body}</div>
}

/** A draft drawn as the tool it will become, in that tool's own theme. */
export function Specimen({ spec }: { spec: AppSpec }) {
  return <div className={`tcard specimen theme-${spec.theme}`}><TemplateBody spec={spec} tag={t('önizleme', 'preview')} board /></div>
}

/** Home: every template on one shelf. */
export function TemplateShelf({ onPick }: { onPick: (template: Template) => void }) {
  return (
    <section>
      <div className="head">
        <h2>{t('Şablonla başla', 'Start from a template')}</h2>
        <button className="btn quiet" aria-label={t(`Tümü: ${TEMPLATES.length} şablon`, `All: ${TEMPLATES.length} templates`)} onClick={() => go('templates')}>
          {t('Tümü', 'All')} <span className="mono muted">{TEMPLATES.length}</span>
        </button>
      </div>
      <div className="shelf">
        {TEMPLATES.map((template) => (
          // Named by title only: the UI tests find a saved tool by a word of its title, and a blurb must not answer for it.
          <TemplateCard key={template.id} template={template} onPick={onPick} label={t(`${template.spec.title} şablonu`, `${template.spec.title} template`)} />
        ))}
      </div>
      <p className="hint">{t('Taslağı açılır; adları değiştirip kaydedersin. Yapay zekâ gerekmez.', 'Opens as a draft; rename what you like and save. No AI needed.')}</p>
    </section>
  )
}

/** The gallery: all templates, filtered by category. */
export function Templates({ onPick }: { onPick: (template: Template) => void }) {
  const [category, setCategory] = useState<Template['category'] | null>(null)
  const categories = [...new Set(TEMPLATES.map((t) => t.category))]
  const shown = category ? TEMPLATES.filter((t) => t.category === category) : TEMPLATES
  return (
    <>
      <header className="bar">
        <button className="btn ghost icon" onClick={back} aria-label={t('Geri', 'Back')}><Icon name="back" /></button>
        <h2 className="grow">{t('Şablonlar', 'Templates')}</h2>
        <span className="mono muted" aria-live="polite">{count(shown.length, 'şablon', 'template')}</span>
      </header>
      <p className="lede">{t('Hazır bir araçla başla. Taslağı açılır; adını ve alan adlarını değiştirip kaydedersin. Yapay zekâ gerekmez.', 'Start from a ready-made tool. It opens as a draft; rename the tool and its fields, then save. No AI needed.')}</p>
      <div className="filters" role="group" aria-label={t('Kategori', 'Category')}>
        <button className="btn quiet" aria-pressed={category === null} onClick={() => setCategory(null)}>{t('Tümü', 'All')}</button>
        {categories.map((name) => (
          <button key={name} className="btn quiet" aria-pressed={category === name} onClick={() => setCategory(name)}>{name}</button>
        ))}
      </div>
      <div className="tgrid">
        {shown.map((template) => <TemplateCard key={template.id} template={template} onPick={onPick} />)}
      </div>
    </>
  )
}
