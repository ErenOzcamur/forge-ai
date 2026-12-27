import { useEffect, useState, type ReactNode } from 'react'
import { countersOf } from '../core/engine'
import type { Repo, Tool } from '../data/repo'
import { TEMPLATES, type Template } from '../data/templates'
import { Confirm, go, Icon, Mark, message, useElapsed, scrollBehavior } from '../ui/kit'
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
  /** A request is out: the bench shows what was asked and the time waited, and the rest steps back. */
  waiting: { status: string; prompt: string } | null
  onExample: (text: string) => void
  onTemplate: (template: Template) => void
  onSignOut: (() => void) | null
}

const start = (way: WayId) => {
  if (way === 'describe') document.querySelector<HTMLTextAreaElement>('.command textarea')?.focus()
  else go(way === 'sketch' ? 'scan' : 'manual')
}

/** Mounted for one request, so the clock starts with it. */
function Wait({ status }: { status: string }) {
  const elapsed = useElapsed()
  return (
    <div className="wait">
      <p className="figure" aria-hidden="true">{elapsed}<small>sn</small></p>
      <p className="mono muted" role="status">{status}</p>
    </div>
  )
}

export function Home({ repo, hasAi, banner, waiting, onExample, onTemplate, onSignOut }: Props) {
  const [tools, setTools] = useState<Tool[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [leaving, setLeaving] = useState(false)
  const load = () => {
    setError(null)
    repo.listTools().then(setTools, (e) => setError(message(e)))
  }
  useEffect(load, [repo])
  // A scoreboard keeps its counters in one row; that is not a record the user added.
  const records = tools?.reduce((sum, tool) => sum + (tool.spec.mode === 'score' ? 0 : tool.recordCount), 0) ?? 0
  // Only someone with an empty bench needs the product explained.
  const isFirstTime = tools?.length === 0
  const isWaiting = waiting !== null
  // The bench is where the wait is shown, and it may have been scrolled away.
  useEffect(() => {
    if (isWaiting) scrollTo({ top: 0, behavior: scrollBehavior() })
  }, [isWaiting])

  return (
    <>
      <div className={isWaiting ? 'bench busy' : 'bench'}>
        <header className="bar">
          <span className="wordmark grow"><Mark />Forge</span>
          {onSignOut ? <button className="btn faint" onClick={() => setLeaving(true)}>Çıkış</button> : <span className="mono muted">bu cihazda</span>}
        </header>
        {waiting ? (
          <>
            <h1 key="asked" className="asked">{waiting.prompt}</h1>
            <Wait status={waiting.status} />
          </>
        ) : (
          <>
            <h1 key="title" className={isFirstTime ? undefined : 'compact'}>{isFirstTime ? 'Bugün hangi aracı kuralım?' : 'Ne kuralım?'}</h1>
            {isFirstTime && <p className="lede">Anlat, çiz ya da elle kur: kayıt tutan, hesap yapan gerçek bir araç çıkar.</p>}
            {error && tools === null ? null : tools === null
              ? <p className="mono muted pulse">araçlar yükleniyor</p>
              : (
                <p className="mono measure">
                  <span>{tools?.length ? `${tools.length} araç` : 'tezgâh boş'}</span>
                  <span>{records > 0 ? `${records} kayıt` : `${TEMPLATES.length} şablon`}</span>
                </p>
              )}
          </>
        )}
        <i className={isWaiting ? 'ruler heat' : 'ruler'} aria-hidden="true" />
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
          <div className="head">
            <h2>Araçların</h2>
            <button className="btn quiet" onClick={() => go('templates')}>Şablonlar<Icon name="chevron" size={14} /></button>
          </div>
          <div className="list">
            {tools.map((tool) => (
              <button key={tool.id} className="row" onClick={() => go(`tool/${tool.id}`)}>
                <span className={`glyph ${tool.spec.theme}`}><Icon name={tool.spec.mode === 'score' ? 'score' : 'rows'} size={18} /></span>
                <span className="grow">
                  <span className="title">{tool.spec.title}</span>
                  <span className="sub clip">{tool.spec.fields.filter((f) => !f.hidden).map((f) => f.label).join(', ')}</span>
                </span>
                <span className="mono muted">{tool.spec.mode === 'score' ? `${countersOf(tool.spec).length} sayaç` : `${tool.recordCount} kayıt`} · v{tool.revision}</span>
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
      {leaving && onSignOut && (
        <Confirm title="Çıkış yapılsın mı?" body="Araçların ve kayıtların hesabında durur; yeniden giriş yapınca geri gelir." action="Çıkış yap"
          onClose={() => setLeaving(false)} onConfirm={onSignOut} />
      )}
    </>
  )
}
