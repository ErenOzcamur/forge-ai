import { useEffect, useMemo, useState } from 'react'
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import type { AppSpec } from './core/spec'
import type { Generate, GenerateResult } from './data/ai-types'
import { createGenerate } from './data/ai'
import { supabase } from './data/client'
import { clearCache, withSpecCache } from './data/offline'
import { deviceStorage } from './data/device'
import { createLocalRepo, type Repo, type Source } from './data/repo'
import { createSupabaseRepo } from './data/supabase-repo'
import { Auth } from './features/auth'
import { Home } from './features/home'
import { Manual } from './features/manual'
import { Scan } from './features/scan'
import { Studio, type Draft } from './features/studio'
import { Templates } from './features/templates'
import { ToolScreen } from './features/tool/ToolScreen'
import type { Template } from './data/templates'
import { CommandBar, go, Icon, Sheet, swap, useRoute } from './ui/kit'
import { useGenerate } from './ui/useGenerate'
import { t } from './core/i18n'
import { takeUnsent } from './ui/lang'

export function App() {
  if (!supabase) return <Shell repo={createLocalRepo(deviceStorage())} generate={null} onSignOut={null} />
  return <CloudApp client={supabase} />
}

function CloudApp({ client }: { client: SupabaseClient }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  useEffect(() => {
    void client.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = client.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => data.subscription.unsubscribe()
  }, [client])

  const userId = session?.user.id
  const services = useMemo(
    () => (userId ? { repo: withSpecCache(createSupabaseRepo(client), localStorage, userId), generate: createGenerate(client) } : null),
    [client, userId],
  )
  if (session === undefined) return <div className="screen"><p className="mono muted pulse">{t('oturum kontrol ediliyor', 'checking your session')}</p></div>
  if (!services || !userId) return <Auth client={client} />
  return (
    <Shell key={userId} repo={services.repo} generate={services.generate}
      onSignOut={() => {
        clearCache(localStorage, userId)
        go('')
        void client.auth.signOut()
      }} />
  )
}

/** A request as the model gets it (answers appended), as the user typed it, and the sketch it came with. */
interface Ask {
  prompt: string
  typed: string
  image?: string
}

interface ShellProps {
  repo: Repo
  generate: Generate | null
  onSignOut: (() => void) | null
}

function Shell({ repo, generate, onSignOut }: ShellProps) {
  const [page = '', param] = useRoute()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [insert, setInsert] = useState(() => ({ text: takeUnsent(), nonce: 0 }))
  const put = (text: string) => setInsert((last) => ({ text, nonce: last.nonce + 1 }))
  /** What the user typed for the request now in flight; an answered question is not part of it. */
  const [asked, setAsked] = useState('')
  const [question, setQuestion] = useState<(Ask & { question: string; options: string[] }) | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const ai = useGenerate(generate)
  // Leaving a page (also with the hardware back button) drops its pending request.
  useEffect(() => () => {
    ai.cancel()
    ai.setError(null)
    setNote(null)
    // A question left behind would resend its sketch from another page.
    setQuestion(null)
  }, [page])

  const open = (spec: AppSpec, source: Source, label: string, uncertain: string[] = []) => {
    setDraft({ id: crypto.randomUUID(), spec, source, note: label, uncertain })
    // The request became a draft: the box is empty the next time home is shown.
    put('')
    // Replace the form's history entry, so back from the saved tool lands on home.
    if (page === 'manual' || page === 'scan' || page === 'templates') swap('studio')
    else go('studio')
  }
  const accept = (result: GenerateResult | null, source: Source, ask: Ask) => {
    if (!result) return false
    if (result.kind === 'spec') open(result.spec, source, `${result.model} · ${(result.ms / 1000).toFixed(1)} ${t('sn · şema ✓', 's · schema ✓')}`, result.uncertain)
    else if (result.kind === 'clarify') setQuestion({ ...ask, question: result.question, options: result.options })
    else setNote(result.message)
    return true
  }
  const openTemplate = (template: Template) => open(template.spec, 'manual', t(`şablon · ${template.category}`, `template · ${template.category}`))
  const create = async (prompt: string, typed = prompt) => {
    setNote(null)
    setAsked(typed)
    // An answer is sent from the question sheet, when the box is already empty. Put the request back now,
    // not after a failure: a late cancel would otherwise overwrite what the user has typed since.
    if (typed !== prompt) put(typed)
    const done = accept(await ai.run({ task: 'create', prompt }), 'text', { prompt, typed })
    return done
  }
  // A sketch keeps its picture, so answering a clarifying question still shows the model the drawing.
  const createFromSketch = async (imageBase64: string, hint: string) => {
    setNote(null)
    const result = await ai.run({ task: 'sketch', imageBase64, mimeType: 'image/jpeg', ...(hint ? { prompt: hint } : {}) })
    accept(result, 'sketch', { prompt: hint, typed: hint, image: imageBase64 })
  }

  if (page === 'tool' && param) return <ToolScreen key={param} id={param} repo={repo} generate={generate} />

  const problem = ai.error ?? note
  return (
    <div className="screen">
      {page === 'studio' && draft ? (
        <Studio repo={repo} draft={draft} onChange={setDraft} onDone={() => setDraft(null)} />
      ) : page === 'scan' ? (
        <Scan busy={ai.busy} error={problem} onCancel={ai.cancel}
          onSend={(imageBase64, hint) => void createFromSketch(imageBase64, hint)} />
      ) : page === 'manual' ? (
        <Manual onSpec={(spec) => open(spec, 'manual', t('elle kuruldu', 'built by hand'))} />
      ) : page === 'templates' ? (
        <Templates onPick={openTemplate} />
      ) : (
        <>
          <Home repo={repo} hasAi={generate !== null} onExample={put} onTemplate={openTemplate} onSignOut={onSignOut}
            waiting={ai.busy ? { status: ai.busy, prompt: asked } : null}
            banner={draft && (
              <button className="btn resume" onClick={() => go('studio')}>
                <span className="grow">{t('Kaydedilmemiş taslağa dön', 'Back to the unsaved draft')}: {draft.spec.title}</span><Icon name="chevron" size={16} />
              </button>
            )} />
          <CommandBar placeholder={t('Aracını anlat…', 'Describe your tool…')} insert={insert} showsWait={false} busy={ai.busy} notice={problem} onSend={create} onCancel={ai.cancel} onCamera={() => go('scan')} />
        </>
      )}
      {question && (
        <Sheet title={question.question} onClose={() => setQuestion(null)}>
          {question.options.map((option) => (
            <button key={option} className="btn" onClick={() => {
              setQuestion(null)
              const answered = `${question.prompt}\n${question.question} ${option}`.trim()
              void (question.image ? createFromSketch(question.image, answered) : create(answered, question.typed))
            }}>{option}</button>
          ))}
        </Sheet>
      )}
    </div>
  )
}
