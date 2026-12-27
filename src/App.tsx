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
import { CommandBar, go, Icon, Sheet, useRoute } from './ui/kit'
import { useGenerate } from './ui/useGenerate'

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
  if (session === undefined) return <div className="screen"><p className="mono muted pulse">oturum kontrol ediliyor</p></div>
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

interface ShellProps {
  repo: Repo
  generate: Generate | null
  onSignOut: (() => void) | null
}

function Shell({ repo, generate, onSignOut }: ShellProps) {
  const [page = '', param] = useRoute()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [example, setExample] = useState('')
  const [question, setQuestion] = useState<{ question: string; options: string[]; prompt: string } | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const ai = useGenerate(generate)
  // Leaving a page (also with the hardware back button) drops its pending request.
  useEffect(() => ai.cancel, [page])

  const open = (spec: AppSpec, source: Source, label: string, uncertain: string[] = []) => {
    setDraft({ id: crypto.randomUUID(), spec, source, note: label, uncertain })
    // Replace the form's history entry, so back from the saved tool lands on home.
    if (page === 'manual' || page === 'scan' || page === 'templates') location.replace('#/studio')
    else go('studio')
  }
  const accept = (result: GenerateResult | null, source: Source, prompt: string) => {
    if (!result) return false
    if (result.kind === 'spec') open(result.spec, source, `${result.model} · ${(result.ms / 1000).toFixed(1)} sn · şema ✓`, result.uncertain)
    else if (result.kind === 'clarify') setQuestion({ question: result.question, options: result.options, prompt })
    else setNote(result.message)
    return true
  }
  const openTemplate = (template: Template) => open(template.spec, 'manual', `şablon · ${template.category}`)
  const create = async (prompt: string) => {
    setNote(null)
    return accept(await ai.run({ task: 'create', prompt }), 'text', prompt)
  }

  if (page === 'tool' && param) return <ToolScreen key={param} id={param} repo={repo} generate={generate} />

  const problem = ai.error ?? note
  return (
    <div className="screen">
      {page === 'studio' && draft ? (
        <Studio repo={repo} draft={draft} onChange={setDraft} onDone={() => setDraft(null)} />
      ) : page === 'scan' ? (
        <Scan busy={ai.busy} error={problem} onCancel={ai.cancel}
          onSend={(imageBase64, hint) => {
            setNote(null)
            void ai.run({ task: 'sketch', imageBase64, mimeType: 'image/jpeg', ...(hint ? { prompt: hint } : {}) })
              .then((result) => accept(result, 'sketch', hint))
          }} />
      ) : page === 'manual' ? (
        <Manual onSpec={(spec) => open(spec, 'manual', 'elle kuruldu')} />
      ) : page === 'templates' ? (
        <Templates onPick={openTemplate} />
      ) : (
        <>
          <Home repo={repo} hasAi={generate !== null} onExample={setExample} onTemplate={openTemplate} onSignOut={onSignOut}
            banner={draft && (
              <button className="btn resume" onClick={() => go('studio')}>
                <span className="grow">Kaydedilmemiş taslağa dön: {draft.spec.title}</span><Icon name="chevron" size={16} />
              </button>
            )} />
          <CommandBar placeholder="Aracını anlat…" initial={example} busy={ai.busy} notice={problem} onSend={create} onCancel={ai.cancel} onCamera={() => go('scan')} />
        </>
      )}
      {question && (
        <Sheet title={question.question} onClose={() => setQuestion(null)}>
          {question.options.map((option) => (
            <button key={option} className="btn" onClick={() => {
              setQuestion(null)
              void create(`${question.prompt}\n${question.question} ${option}`)
            }}>{option}</button>
          ))}
        </Sheet>
      )}
    </div>
  )
}
