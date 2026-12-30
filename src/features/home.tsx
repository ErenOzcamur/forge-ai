import { useEffect, useState, type ReactNode } from 'react'
import { countersOf } from '../core/engine'
import type { Repo, Tool } from '../data/repo'
import { TEMPLATES, type Template } from '../data/templates'
import { Confirm, go, Icon, LangSwitch, Mark, message, useElapsed, scrollBehavior } from '../ui/kit'
import { Capabilities, Ways, type WayId } from './guide'
import { TemplateShelf } from './templates'
import { count, t } from '../core/i18n'

const EXAMPLES = [
  t('Öğrenci kodu, vize ve final girebildiğim bir not takipçisi', 'A grade tracker where I enter student code, midterm and final'),
  t('Harcamalarımı kategoriyle tutup toplamı gösteren bir araç', 'A tool that keeps my spending by category and shows the total'),
  t('İki takım için artı eksi düğmeli skor tablosu', 'A scoreboard for two teams with plus and minus buttons'),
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
      <p className="figure" aria-hidden="true">{elapsed}<small>{t('sn', 's')}</small></p>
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
          {!banner && !waiting && <LangSwitch />}
          {onSignOut ? <button className="btn faint" onClick={() => setLeaving(true)}>{t('Çıkış', 'Sign out')}</button> : <span className="mono muted">{t('bu cihazda', 'on this device')}</span>}
        </header>
        {waiting ? (
          <>
            <h1 key="asked" className="asked">{waiting.prompt}</h1>
            <Wait status={waiting.status} />
          </>
        ) : (
          <>
            <h1 key="title" className={isFirstTime ? undefined : 'compact'}>{isFirstTime ? t('Bugün hangi aracı kuralım?', 'What shall we build today?') : t('Ne kuralım?', 'What shall we build?')}</h1>
            {isFirstTime && <p className="lede">{t('Anlat, çiz ya da elle kur: kayıt tutan, hesap yapan gerçek bir araç çıkar.', 'Describe it, sketch it or build it by hand: you get a real tool that keeps records and does the maths.')}</p>}
            {error && tools === null ? null : tools === null
              ? <p className="mono muted pulse">{t('araçlar yükleniyor', 'loading tools')}</p>
              : (
                <p className="mono measure">
                  <span>{tools?.length ? count(tools.length, 'araç', 'tool') : t('tezgâh boş', 'empty bench')}</span>
                  <span>{records > 0 ? count(records, 'kayıt', 'record') : count(TEMPLATES.length, 'şablon', 'template')}</span>
                </p>
              )}
          </>
        )}
        <i className={isWaiting ? 'ruler heat' : 'ruler'} aria-hidden="true" />
      </div>
      <Ways onPick={start} hasAi={hasAi} />
      {!hasAi && <p className="hint">{t('Bu kurulumda yapay zekâ kapalı: anlatma ve çizim yanıt vermez. Şablonlar ve elle kurma çalışır.', 'AI is off in this setup, so describing and sketching will not answer. Templates and building by hand work.')}</p>}
      {banner}
      {error && (
        <div className="card">
          <p className="error" role="alert">{error}</p>
          <button className="btn" onClick={load}>{t('Tekrar dene', 'Try again')}</button>
        </div>
      )}
      {tools && tools.length > 0 && (
        <section>
          <div className="head">
            <h2>{t('Araçların', 'Your tools')}</h2>
            <button className="btn quiet" onClick={() => go('templates')}>{t('Şablonlar', 'Templates')}<Icon name="chevron" size={14} /></button>
          </div>
          <div className="list">
            {tools.map((tool) => (
              <button key={tool.id} className="row" onClick={() => go(`tool/${tool.id}`)}>
                <span className={`glyph ${tool.spec.theme}`}><Icon name={tool.spec.mode === 'score' ? 'score' : 'rows'} size={18} /></span>
                <span className="grow">
                  <span className="title">{tool.spec.title}</span>
                  <span className="sub clip">{tool.spec.fields.filter((f) => !f.hidden).map((f) => f.label).join(', ')}</span>
                </span>
                <span className="mono muted">{tool.spec.mode === 'score' ? count(countersOf(tool.spec).length, 'sayaç', 'counter') : count(tool.recordCount, 'kayıt', 'record')} · v{tool.revision}</span>
                <Icon name="chevron" size={16} />
              </button>
            ))}
          </div>
        </section>
      )}
      <TemplateShelf onPick={onTemplate} />
      {hasAi && tools && tools.length < FEW_TOOLS && (
        <section>
          <h2 className="head">{t('Örnek istekler', 'Example requests')}</h2>
          <div className="list">
            {EXAMPLES.map((example) => (
              <button key={example} className="row example" onClick={() => onExample(example)}>
                <span className="grow">{example}</span>
                <Icon name="insert" size={16} />
              </button>
            ))}
          </div>
          <p className="hint">{t('Dokununca yalnız yazı kutusuna eklenir, gönderilmez.', 'Tapping one only puts it in the box; nothing is sent.')}</p>
        </section>
      )}
      <section>
        <h2 className="head">{t('Kurduktan sonra', 'Once it is built')}</h2>
        <Capabilities />
      </section>
      {leaving && onSignOut && (
        <Confirm title={t('Çıkış yapılsın mı?', 'Sign out?')} body={t('Araçların ve kayıtların hesabında durur; yeniden giriş yapınca geri gelir.', 'Your tools and records stay in your account and return when you sign in again.')} action={t('Çıkış yap', 'Sign out')}
          onClose={() => setLeaving(false)} onConfirm={onSignOut} />
      )}
    </>
  )
}
