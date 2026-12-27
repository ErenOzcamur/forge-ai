import { SystemBars, SystemBarsStyle } from '@capacitor/core'
import { useCallback, useEffect, useRef, useState } from 'react'
import { evaluateRecord, runAction, summarize, type RecordData, type Row } from '../../core/engine'
import type { Part, PartKind } from '../../core/parts'
import { checkEdit, restoreSpec, type AppSpec } from '../../core/spec'
import type { Generate } from '../../data/ai-types'
import type { Repo, Source, Tool, Version } from '../../data/repo'
import { back, CommandBar, Confirm, go, Icon, message, Sheet, show } from '../../ui/kit'
import { useGenerate } from '../../ui/useGenerate'
import { ChangeSheet, GoalSheet, HistorySheet, Playground, RecordSheet } from './sheets'
import { TeachSheet } from './teach'
import { partProps, PartSheet, PartsSheet, usePartPress } from './touch'

type Action = AppSpec['actions'][number]

type Panel =
  | { kind: 'record'; row: Row | null }
  | { kind: 'goal'; row: Row }
  | { kind: 'play' } | { kind: 'history' } | { kind: 'menu' } | { kind: 'delete' } | { kind: 'reset'; actionId: string }
  | { kind: 'change'; spec: AppSpec; source: Source; revision: number }
  | { kind: 'clarify'; question: string; options: string[]; prompt: string }
  | { kind: 'teach' } | { kind: 'parts' } | { kind: 'part'; part: Part }
  | null

export function ToolScreen({ id, repo, generate }: { id: string; repo: Repo; generate: Generate | null }) {
  const [tool, setTool] = useState<Tool | null>(null)
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)
  const [panel, setPanel] = useState<Panel>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [undo, setUndo] = useState<{ spec: AppSpec; revision: number } | null>(null)
  // Records must be read before they may be written, or a cached tool would overwrite them.
  const [ready, setReady] = useState(false)
  const [title, setTitle] = useState('')
  const ai = useGenerate(generate)
  const touch = usePartPress((part) => setPanel({ kind: 'part', part }))

  const load = useCallback(async () => {
    setError(null)
    try {
      const found = await repo.getTool(id)
      setTool(found)
      if (found) {
        setRows(await repo.listRecords(id))
        setReady(true)
      }
    } catch (failure) {
      setError(message(failure))
    } finally {
      setLoading(false)
    }
  }, [repo, id])
  useEffect(() => {
    void load()
  }, [load])
  // Status bar icons must stay readable on a light (paper) tool.
  const paper = tool?.spec.theme === 'paper'
  useEffect(() => {
    if (!paper) return
    void SystemBars.setStyle({ style: SystemBarsStyle.Light })
    return () => void SystemBars.setStyle({ style: SystemBarsStyle.Dark })
  }, [paper])
  const loadVersions = useCallback(() => repo.listVersions(id), [repo, id])
  const close = useCallback(() => {
    setPanel(null)
    setError(null)
  }, [])

  // Counter taps update the screen at once and are written one after another.
  const queue = useRef(Promise.resolve())
  const taps = useRef(0)
  const scoreRow = useRef<Row | null>(null)
  scoreRow.current = rows[0] ?? scoreRow.current

  /** Runs a write; on failure nothing on screen changes. */
  const write = async (job: () => Promise<void>) => {
    setSaving(true)
    setError(null)
    try {
      await job()
      close()
    } catch (failure) {
      setError(message(failure))
    } finally {
      setSaving(false)
    }
  }

  if (loading || !tool) {
    return (
      <div className="screen">
        <header className="bar"><button className="btn ghost icon" onClick={back} aria-label="Geri"><Icon name="back" /></button></header>
        {loading ? <p className="mono muted pulse">açılıyor</p> : <p className="error" role="alert">{error ?? 'Bu araç bulunamadı.'}</p>}
        {!loading && error && <button className="btn" onClick={() => void load()}>Tekrar dene</button>}
      </div>
    )
  }

  const { spec, revision } = tool
  const visible = spec.fields.filter((f) => !f.hidden)
  const canGoal = spec.rules.length > 0 && visible.some((f) => f.type === 'number')
  const canTeach = spec.mode === 'records' && visible.filter((f) => f.type === 'number').length >= 2
  const mark = (kind: PartKind, partId: string) => partProps({ kind, id: partId }, panel?.kind === 'part' ? panel.part : null)
  const review = (next: AppSpec) => setPanel({ kind: 'change', spec: next, source: 'manual', revision })

  const commit = (next: AppSpec, source: Source, expected = revision) =>
    write(async () => {
      const updated = await repo.commitVersion(id, expected, next, source)
      setTool(updated)
      setUndo(source === 'restore' ? null : { spec, revision: updated.revision })
    })

  const press = (actionId: string) => {
    // One scoreboard per tool: its row is keyed by the tool itself.
    const current: Row = scoreRow.current ?? { id, data: {} }
    const tap = ++taps.current
    const next = { id: current.id, data: runAction(actionSpec, actionId, current.data) }
    scoreRow.current = next
    setRows([next])
    queue.current = queue.current.then(async () => {
      try {
        await repo.saveRecord(id, next)
        setError(null)
      } catch (failure) {
        setError(`Kaydedilemedi: ${message(failure)}`)
        // A newer tap carries the full score and will be written next; only the last one rolls back.
        if (tap !== taps.current) return
        scoreRow.current = null
        const stored = await repo.listRecords(id).catch(() => null)
        if (stored) setRows(stored)
      }
    })
  }

  // A score tool without its own buttons still gets +1 / -1 for every number.
  const counters = spec.fields.filter((f) => f.type === 'number' && !f.hidden)
  const actionSpec: AppSpec = spec.mode !== 'score' || spec.actions.length
    ? spec
    : {
        ...spec,
        actions: counters.flatMap((f) => [
          { id: `${f.id}__dec`, label: `${f.label} −1`, steps: [{ op: 'add' as const, field: f.id, by: -1 }], confirm: false },
          { id: `${f.id}__inc`, label: `${f.label} +1`, steps: [{ op: 'add' as const, field: f.id, by: 1 }], confirm: false },
        ]),
      }
  const score = { ...Object.fromEntries(counters.map((f) => [f.id, f.min ?? 0])), ...rows[0]?.data }

  // A button that only adds to one counter sits under that counter; the rest are listed below.
  const stepOf = (a: Action) => (a.steps.length === 1 && a.steps[0]!.op === 'add' ? a.steps[0]! : null)
  const key = (a: Action) => {
    const step = stepOf(a)
    const after = runAction(actionSpec, a.id, score)
    return (
      <button key={a.id} {...(actionSpec === spec ? mark('action', a.id) : {})} className={`btn ${step && step.by > 0 ? 'primary' : ''}`} aria-label={a.label} disabled={!ready || counters.every((f) => after[f.id] === score[f.id])}
        onClick={() => (a.confirm ? setPanel({ kind: 'reset', actionId: a.id }) : press(a.id))}>
        {step && actionSpec !== spec ? <span className="mono">{step.by > 0 ? '+' : '−'}{show(Math.abs(step.by))}</span> : a.label}
      </button>
    )
  }

  const ask = async (prompt: string) => {
    setNote(null)
    const result = await ai.run({ task: 'edit', prompt, spec })
    if (!result) return false
    if (result.kind === 'unsupported') setNote(result.message)
    else if (result.kind === 'clarify') setPanel({ kind: 'clarify', question: result.question, options: result.options, prompt })
    else {
      const problems = checkEdit(spec, result.spec)
      if (problems.length) setNote(problems.join('. '))
      else setPanel({ kind: 'change', spec: result.spec, source: 'text', revision })
    }
    return true
  }

  return (
    <div className={`screen theme-${spec.theme}`} {...touch}>
      <header className="bar">
        <button className="btn ghost icon" onClick={() => go('')} aria-label="Forge'a dön"><Icon name="back" /></button>
        <span className="grow" />
        {spec.params.length > 0 && <button className="btn quiet" onClick={() => setPanel({ kind: 'play' })}><Icon name="sliders" size={16} />Dene</button>}
        <button className="btn quiet" onClick={() => setPanel({ kind: 'history' })}><Icon name="history" size={16} />Sürümler <span className="mono muted">v{revision}</span></button>
        <button className="btn ghost icon" aria-label="Araç menüsü" onClick={() => { setTitle(spec.title); setPanel({ kind: 'menu' }) }}><Icon name="more" /></button>
      </header>
      <div>
        <h1>{spec.title}</h1>
        <p className="mono muted">{spec.mode === 'score' ? `${counters.length} sayaç` : `${visible.length} alan · ${rows.length} kayıt`}</p>
      </div>

      {(error && !panel) && <p className="error" role="alert">{error} <button className="btn" onClick={() => void load()}>Yenile</button></p>}
      {(ai.error ?? note) && <p className="card" role="alert">{ai.error ?? note}</p>}
      {undo?.revision === revision && (
        <div className="bar applied">
          <Icon name="check" size={18} />
          <span className="grow mono">v{revision} uygulandı</span>
          <button className="btn quiet" disabled={saving} onClick={() => void commit(restoreSpec(spec, undo.spec), 'restore', undo.revision)}><Icon name="undo" size={16} />Geri al</button>
        </div>
      )}

      {spec.mode === 'score' ? (
        <>
          <div className="counters">
            {counters.map((f) => (
              <div key={f.id} className="counter">
                <p className="muted" {...mark('field', f.id)}>{f.label}</p>
                <p className="figure" aria-live="polite"><span key={show(score[f.id])}>{show(score[f.id])}</span></p>
                <div className="keys">{actionSpec.actions.filter((a) => stepOf(a)?.field === f.id).map(key)}</div>
              </div>
            ))}
          </div>
          <div className="grid">{actionSpec.actions.filter((a) => !stepOf(a)).map(key)}</div>
        </>
      ) : (
        <>
          {spec.summaries.length > 0 && (
            <div className="gauge">
              {summarize(spec, rows.map((r) => r.data)).map((s) => (
                <div key={s.id} {...mark('summary', s.id)}>
                  <p className="muted">{s.label}</p>
                  <p className={s.value === null ? 'muted' : 'figure'}>{s.value === null ? 'Henüz veri yok' : show(s.value)}</p>
                  <p className="mono muted">{s.count}/{rows.length} kayıt</p>
                </div>
              ))}
            </div>
          )}
          <button className="btn primary" disabled={!ready} onClick={() => setPanel({ kind: 'record', row: null })}><Icon name="plus" size={18} />Yeni kayıt</button>
          {rows.length === 0 && <p className="muted">Henüz kayıt yok.</p>}
          <div className="list">
            {rows.map((row) => {
              const { values, status } = evaluateRecord(spec, row.data)
              const [first, ...rest] = [...visible, ...spec.computed]
              const kindOf = (f: object): PartKind => ('formula' in f ? 'computed' : 'field')
              return (
                <div key={row.id} className="record">
                  <button className="row grow" onClick={() => setPanel({ kind: 'record', row })}>
                    <span className="grow">
                      <span className="title" {...(first ? mark(kindOf(first), first.id) : {})}>{first && show(values[first.id])}</span>
                      <span className="mono pairs">{rest.map((f) => <span key={f.id} {...mark(kindOf(f), f.id)}>{f.label} <b>{show(values[f.id])}</b></span>)}</span>
                    </span>
                    {status && <span className={`tag ${status.tone}`} {...mark('rule', status.label)}>{status.label}</span>}
                  </button>
                  {canGoal && <button className="btn ghost icon" aria-label="Hedef bul" title="Hedef bul" onClick={() => setPanel({ kind: 'goal', row })}><Icon name="target" /></button>}
                </div>
              )
            })}
          </div>
        </>
      )}

      <CommandBar placeholder="Bu aracı değiştir…" busy={ai.busy} onSend={ask} onCancel={ai.cancel} />

      {panel?.kind === 'record' && (
        <RecordSheet spec={spec} row={panel.row} saving={saving} error={error} onClose={close}
          onSave={(data: RecordData) => {
            const row = { id: panel.row?.id ?? crypto.randomUUID(), data }
            void write(async () => {
              await repo.saveRecord(id, row)
              setRows((all) => (panel.row ? all.map((r) => (r.id === row.id ? row : r)) : [...all, row]))
            })
          }}
          onDelete={panel.row ? () => void write(async () => {
            await repo.deleteRecord(id, panel.row!.id)
            setRows((all) => all.filter((r) => r.id !== panel.row!.id))
          }) : null} />
      )}
      {panel?.kind === 'goal' && <GoalSheet spec={spec} row={panel.row} onClose={close} />}
      {panel?.kind === 'play' && <Playground spec={spec} rows={rows} onClose={close} onReview={review} />}
      {panel?.kind === 'teach' && <TeachSheet spec={spec} onClose={close} onReview={review} />}
      {panel?.kind === 'parts' && <PartsSheet spec={spec} onClose={close} onPick={(part) => setPanel({ kind: 'part', part })} />}
      {panel?.kind === 'part' && (
        <PartSheet key={panel.part.kind + panel.part.id} spec={spec} part={panel.part} busy={ai.busy} notice={ai.error ?? note} onClose={close}
          onReview={review} onAsk={ask} onCancel={ai.cancel} />
      )}
      {panel?.kind === 'change' && (
        <ChangeSheet before={spec} after={panel.spec} rows={rows} saving={saving} error={error} onClose={close}
          onApply={() => void commit(panel.spec, panel.source, panel.revision)} />
      )}
      {panel?.kind === 'history' && (
        <HistorySheet load={loadVersions} current={revision} onClose={close}
          onTry={(v: Version) => setPanel({ kind: 'change', spec: restoreSpec(spec, v.spec), source: 'restore', revision })} />
      )}
      {panel?.kind === 'clarify' && (
        <Sheet title={panel.question} onClose={close}>
          {panel.options.map((option) => (
            <button key={option} className="btn" onClick={() => { close(); void ask(`${panel.prompt}\n${panel.question} ${option}`) }}>{option}</button>
          ))}
        </Sheet>
      )}
      {panel?.kind === 'menu' && (
        <Sheet title="Araç" onClose={close}>
          <label className="field">Ad<input className="input" maxLength={48} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
          <button className="btn primary" disabled={saving || !title.trim() || title === spec.title} onClick={() => void commit({ ...spec, title: title.trim() }, 'manual')}>Adı kaydet</button>
          <button className="btn" disabled={saving} onClick={() => void commit({ ...spec, theme: spec.theme === 'paper' ? 'midnight' : 'paper' }, 'manual')}>
            {spec.theme === 'paper' ? 'Gece temasına geç' : 'Kâğıt temasına geç'}
          </button>
          <button className="btn" onClick={() => setPanel({ kind: 'parts' })}><Icon name="rows" size={18} />Parçalar</button>
          {canTeach && <button className="btn" onClick={() => setPanel({ kind: 'teach' })}><Icon name="formula" size={18} />Örnekle öğret</button>}
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn ghost danger" onClick={() => setPanel({ kind: 'delete' })}><Icon name="trash" size={18} />Aracı sil</button>
        </Sheet>
      )}
      {panel?.kind === 'delete' && (
        <Confirm title={`“${spec.title}” silinsin mi?`} body={`${rows.length} kayıt ve tüm sürümler silinecek. Geri alınamaz.`} action="Aracı ve kayıtları sil" onClose={close}
          onConfirm={() => void write(async () => {
            await repo.deleteTool(id)
            go('')
          })} />
      )}
      {panel?.kind === 'reset' && (
        <Confirm title="Emin misin?" body="Değerler değişecek." action="Evet, uygula" onClose={close}
          onConfirm={() => { press(panel.actionId); close() }} />
      )}
    </div>
  )
}
