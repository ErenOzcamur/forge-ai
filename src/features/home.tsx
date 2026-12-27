import { useEffect, useState, type ReactNode } from 'react'
import type { Repo, Tool } from '../data/repo'
import { TEMPLATES, type Template } from '../data/templates'
import { go, Icon, Mark, message } from '../ui/kit'
import { Capabilities, Ways, type WayId } from './guide'
import { TemplateShelf } from './templates'

const EXAMPLES = [
  'Öğrenci kodu, vize ve final girebildiğim bir not takipçisi',
  'Harcamalarımı kategoriyle tutup toplamı gösteren bir araç',
  'İki takım için artı eksi düğmeli skor tablosu',
]
const FEW_TOOLS = 3

interface Props {
  repo: Repo
  hasAi: boolean
  /** Shown right under the three ways: an unsaved draft to return to. */
  banner?: ReactNode
  onExample: (text: string) => void
  onTemplate: (template: Template) => void
  onSignOut: (() => void) | null
}

const start = (way: WayId) => {
  if (way === 'describe') document.querySelector<HTMLTextAreaElement>('.command textarea')?.focus()
  else go(way === 'sketch' ? 'scan' : 'manual')
}

export function Home({ repo, hasAi, banner, onExample, onTemplate, onSignOut }: Props) {
  const [tools, setTools] = useState<Tool[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const load = () => {
    setError(null)
    repo.listTools().then(setTools, (e) => setError(message(e)))
  }
  useEffect(load, [repo])
  const records = tools?.reduce((sum, tool) => sum + tool.recordCount, 0) ?? 0

  return (
    <>
      <div className="bench">
        <header className="bar">
          <span className="wordmark grow"><Mark />Forge</span>
          {onSignOut ? <button className="btn quiet" onClick={onSignOut}>Çıkış</button> : <span className="mono muted">bu cihazda</span>}
        </header>
        <h1>Bugün hangi aracı kuralım?</h1>
        <p className="lede">Anlat, çiz ya da elle kur: kayıt tutan, hesap yapan gerçek bir araç çıkar.</p>
        {tools === null && !error
          ? <p className="mono muted pulse">araçlar yükleniyor</p>
          : (
            <p className="mono measure">
              <span>{tools?.length ? `${tools.length} araç` : 'tezgâh boş'}</span>
              <span>{records > 0 ? `${records} kayıt` : `${TEMPLATES.length} şablon`}</span>
            </p>
          )}
        <i className="ruler" aria-hidden="true" />
      </div>
      <Ways onPick={start} hasAi={hasAi} />
      {!hasAi && <p className="hint">Bu kurulumda yapay zekâ kapalı: anlatma ve çizim yanıt vermez. Şablonlar ve elle kurma çalışır.</p>}
      {banner}
      {error && (
        <div className="card">
          <p className="error" role="alert">{error}</p>
          <button className="btn" onClick={load}>Tekrar dene</button>
        </div>
      )}
      {tools && tools.length > 0 && (
        <section>
          <h2 className="head">Araçların</h2>
          <div className="list">
            {tools.map((tool) => (
              <button key={tool.id} className="row" onClick={() => go(`tool/${tool.id}`)}>
                <span className={`glyph ${tool.spec.theme}`}><Icon name={tool.spec.mode === 'score' ? 'score' : 'rows'} size={18} /></span>
                <span className="grow">
                  <span className="title">{tool.spec.title}</span>
                  <span className="sub clip">{tool.spec.fields.filter((f) => !f.hidden).map((f) => f.label).join(', ')}</span>
                </span>
                <span className="mono muted">{tool.recordCount} kayıt · v{tool.revision}</span>
                <Icon name="chevron" size={16} />
              </button>
            ))}
          </div>
        </section>
      )}
      <TemplateShelf onPick={onTemplate} />
      {hasAi && tools && tools.length < FEW_TOOLS && (
        <section>
          <h2 className="head">Örnek istekler</h2>
          <div className="list">
            {EXAMPLES.map((example) => (
              <button key={example} className="row example" onClick={() => onExample(example)}>
                <span className="grow">{example}</span>
                <Icon name="insert" size={16} />
              </button>
            ))}
          </div>
          <p className="hint">Dokununca yalnız yazı kutusuna eklenir, gönderilmez.</p>
        </section>
      )}
      <section>
        <h2 className="head">Kurduktan sonra</h2>
        <Capabilities />
      </section>
    </>
  )
}
