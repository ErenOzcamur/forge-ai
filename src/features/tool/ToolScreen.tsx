import { useCallback, useEffect, useRef, useState } from 'react'
import { counterStep, countersOf, evaluateRecord, runAction, summarize, withCounterKeys, type RecordData, type Row } from '../../core/engine'
import type { Part, PartKind } from '../../core/parts'
import { checkEdit, restoreSpec, type AppSpec } from '../../core/spec'
import type { Generate } from '../../data/ai-types'
import type { Repo, Source, Tool, Version } from '../../data/repo'
import { back, CommandBar, Confirm, Fresh, go, Icon, message, Sheet, show, scrollBehavior } from '../../ui/kit'
import { useGenerate } from '../../ui/useGenerate'
import { Insights } from './insights'
import { ChangeSheet, GoalSheet, HistorySheet, Playground, RecordSheet } from './sheets'
import { TeachSheet } from './teach'
import { partProps, PartSheet, PartsSheet, usePartPress } from './touch'
import { count, t } from '../../core/i18n'

type Action = AppSpec['actions'][number]

type Panel =
  | { kind: 'record'; row: Row | null }
  | { kind: 'goal'; row: Row }
  | { kind: 'play' } | { kind: 'history' } | { kind: 'menu' } | { kind: 'delete' } | { kind: 'reset'; actionId: string }
  | { kind: 'change'; spec: AppSpec; source: Source; revision: number }
  | { kind: 'clarify'; question: string; options: string[]; prompt: string }
  | { kind: 'teach' } | { kind: 'parts' } | { kind: 'part'; part: Part }
  | null

/** The row that was just saved comes into view; a new one sits last, often under the command bar. */
const reveal = (light: HTMLElement | null) => {
  light?.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() })
}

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
  // The record saved last, lit once. The turn replays it when the same record is saved again.
  const [saved, setSaved] = useState<{ id: string; turn: number } | null>(null)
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
        <header className="bar"><button className="btn ghost icon" onClick={back} aria-label={t('Geri', 'Back')}><Icon name="back" /></button></header>
        {loading ? <p className="mono muted pulse">{t('açılıyor', 'opening')}</p> : <p className="error" role="alert">{error ?? t('Bu araç bulunamadı.', 'This tool was not found.')}</p>}
        {!loading && error && <button className="btn" onClick={() => void load()}>{t('Tekrar dene', 'Try again')}</button>}
      </div>
    )
  }

  const { spec, revision } = tool
  const visible = spec.fields.filter((f) => !f.hidden)
  const canGoal = spec.rules.length > 0 && visible.some((f) => f.type === 'number')
  const canTeach = spec.mode === 'records' && visible.filter((f) => f.type === 'number').length >= 2
  const mark = (kind: PartKind, partId: string) => partProps({ kind, id: partId }, panel?.kind === 'part' ? panel.part : null)
  // A record is read as its first column, then the rest as label and value.
  const [first, ...rest] = [...visible, ...spec.computed]
  const kindOf = (f: object): PartKind => ('formula' in f ? 'computed' : 'field')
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
      // A newer tap carries the full score, so only the latest is written: fast tapping leaves little unsaved.
      if (tap !== taps.current) return
      try {
        await repo.saveRecord(id, next)
        setError(null)
      } catch (failure) {
        setError(t(`Kaydedilemedi: ${message(failure)}`, `Not saved: ${message(failure)}`))
        // A newer tap carries the full score and will be written next; only the last one rolls back.
        if (tap !== taps.current) return
        scoreRow.current = null
        const stored = await repo.listRecords(id).catch(() => null)
        if (stored) setRows(stored)
      }
    })
  }

  const counters = countersOf(spec)
  const actionSpec = withCounterKeys(spec)
  const score = { ...Object.fromEntries(counters.map((f) => [f.id, f.min ?? 0])), ...rows[0]?.data }
  /** What a button would do to the counters right now, as "Ev sahibi 2 → 0". */
  const effectOf = (actionId: string) => {
    const after = runAction(actionSpec, actionId, score)
    // Hidden counters are reset too, so they are named as well.
    return spec.fields.filter((f) => f.type === 'number' && after[f.id] !== score[f.id]).map((f) => `${f.label} ${show(score[f.id])} → ${show(after[f.id])}`)
  }

  const labelOf = (actionId: string) => actionSpec.actions.find((a) => a.id === actionId)?.label ?? ''

  // A button that only adds to one counter sits under that counter; the rest are listed below.
  const key = (a: Action) => {
    const step = counterStep(a)
    return (
      <button key={a.id} {...(actionSpec === spec ? mark('action', a.id) : {})} className={`btn ${step && step.by > 0 ? 'primary' : ''}`} aria-label={a.label} disabled={!ready || effectOf(a.id).length === 0}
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
        <button className="btn ghost icon" onClick={() => go('')} aria-label={t("Forge'a dön", 'Back to Forge')}><Icon name="back" /></button>
        <span className="grow" />
        {spec.params.length > 0 && <button className="btn quiet" onClick={() => setPanel({ kind: 'play' })}><Icon name="sliders" size={16} />{t('Dene', 'Try')}</button>}
        <button className="btn quiet" onClick={() => setPanel({ kind: 'history' })}><Icon name="history" size={16} />{t('Sürümler', 'Versions')} <span className="mono muted">v{revision}</span></button>
        <button className="btn ghost icon" aria-label={t('Araç menüsü', 'Tool menu')} onClick={() => { setTitle(spec.title); setPanel({ kind: 'menu' }) }}><Icon name="more" /></button>
      </header>
      <div>
        <h1>{spec.title}</h1>
        <p className="mono muted">{spec.mode === 'score' ? count(counters.length, 'sayaç', 'counter') : `${count(visible.length, 'alan', 'field')} · ${count(rows.length, 'kayıt', 'record')}`}</p>
      </div>

      {(error && !panel) && <p className="error" role="alert">{error} <button className="btn" onClick={() => void load()}>{t('Yenile', 'Reload')}</button></p>}
      {undo?.revision === revision && (
        <div className="bar applied">
          <Icon name="check" size={18} />
          <span className="grow mono">v{revision} {t('uygulandı', 'applied')}</span>
          <button className="btn quiet" disabled={saving} onClick={() => void commit(restoreSpec(spec, undo.spec), 'restore', undo.revision)}><Icon name="undo" size={16} />{t('Geri al', 'Undo')}</button>
        </div>
      )}

      {spec.mode === 'score' ? (
        <>
          <div className="counters">
            {counters.map((f) => (
              <div key={f.id} className="counter">
                <p className="muted" {...mark('field', f.id)}>{f.label}</p>
                <p className="figure" aria-live="polite"><Fresh value={score[f.id]} effect="tick">{show(score[f.id])}</Fresh></p>
                <div className="keys">{actionSpec.actions.filter((a) => counterStep(a)?.field === f.id).map(key)}</div>
              </div>
            ))}
          </div>
          <div className="grid">{actionSpec.actions.filter((a) => !counterStep(a)).map(key)}</div>
        </>
      ) : (
        <>
          {spec.summaries.length > 0 && (
            <div className="gauge">
              {summarize(spec, rows.map((r) => r.data)).map((s) => (
                <div key={s.id} {...mark('summary', s.id)}>
                  <p className="muted">{s.label}</p>
                  <p className={s.value === null ? 'figure muted' : 'figure'}><Fresh value={s.value} effect="tick">{show(s.value)}</Fresh></p>
                  {/* Only worth saying when some records are left out of the figure. */}
                  {s.count < rows.length && <p className="mono muted">{s.count}/{count(rows.length, 'kayıt', 'record')}</p>}
                </div>
              ))}
            </div>
          )}
          <Insights spec={spec} rows={rows} />
          <button className="btn primary" disabled={!ready} onClick={() => setPanel({ kind: 'record', row: null })}><Icon name="plus" size={18} />{t('Yeni kayıt', 'New record')}</button>
          {ready && rows.length === 0 && (
            <div className="blank">
              {/* The shape of a record, drawn from the tool's own labels. No values are made up. */}
              <div className="row" aria-hidden="true">
                <span className="grow">
                  <span className="title">{first?.label}</span>
                  <span className="mono pairs">{rest.map((f) => <span key={f.id}>{f.label} <b>—</b></span>)}</span>
                </span>
              </div>
              <p className="mono muted">{t('Henüz kayıt yok. İlk kayıt buraya gelir.', 'No records yet. The first one goes here.')}</p>
            </div>
          )}
          <div className="list">
            {rows.map((row) => {
              const { values, status } = evaluateRecord(spec, row.data)
              return (
                <div key={row.id} className="record">
                  {/* Only the light is remounted on a save; the row stays, so a status that changed can show it. */}
                  {saved?.id === row.id && <i key={saved.turn} ref={reveal} className="flash" aria-hidden="true" />}
                  <button className="row grow" onClick={() => setPanel({ kind: 'record', row })}>
                    <span className="grow">
                      <span className="title" {...(first ? mark(kindOf(first), first.id) : {})}>{first && show(values[first.id])}</span>
                      <span className="mono pairs">{rest.map((f) => <span key={f.id} {...mark(kindOf(f), f.id)}>{f.label} <b>{show(values[f.id])}</b></span>)}</span>
                    </span>
                    {status && <Fresh value={status.label} effect="stamp" className={`tag ${status.tone}`} {...mark('rule', status.label)}>{status.label}</Fresh>}
                  </button>
                  {canGoal && <button className="btn ghost icon" aria-label={t('Hedef bul', 'Goal seek')} title={t('Hedef bul', 'Goal seek')} onClick={() => setPanel({ kind: 'goal', row })}><Icon name="target" /></button>}
                </div>
              )
            })}
          </div>
        </>
      )}

      <CommandBar placeholder={t('Bu aracı değiştir…', 'Change this tool…')} busy={ai.busy} notice={ai.error ?? note} onSend={ask} onCancel={ai.cancel} />

      {panel?.kind === 'record' && (
        <RecordSheet spec={spec} row={panel.row} saving={saving} error={error} onClose={close}
          onSave={(data: RecordData) => {
            const row = { id: panel.row?.id ?? crypto.randomUUID(), data }
            void write(async () => {
              await repo.saveRecord(id, row)
              setRows((all) => (panel.row ? all.map((r) => (r.id === row.id ? row : r)) : [...all, row]))
              setSaved((last) => ({ id: row.id, turn: (last?.turn ?? 0) + 1 }))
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
        <Sheet title={t('Araç', 'Tool')} onClose={close}>
          <label className="field">{t('Ad', 'Name')}<input className="input" maxLength={48} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
          <button className="btn primary" disabled={saving || !title.trim() || title === spec.title} onClick={() => void commit({ ...spec, title: title.trim() }, 'manual')}>{t('Adı kaydet', 'Save name')}</button>
          <button className="btn" disabled={saving} onClick={() => void commit({ ...spec, theme: spec.theme === 'paper' ? 'midnight' : 'paper' }, 'manual')}>
            {spec.theme === 'paper' ? t('Gece temasına geç', 'Switch to the night theme') : t('Kâğıt temasına geç', 'Switch to the paper theme')}
          </button>
          <button className="btn" onClick={() => setPanel({ kind: 'parts' })}><Icon name="rows" size={18} />{t('Parçalar', 'Parts')}</button>
          {canTeach && <button className="btn" onClick={() => setPanel({ kind: 'teach' })}><Icon name="formula" size={18} />{t('Örnekle öğret', 'Teach by example')}</button>}
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn ghost danger" onClick={() => setPanel({ kind: 'delete' })}><Icon name="trash" size={18} />{t('Aracı sil', 'Delete tool')}</button>
        </Sheet>
      )}
      {panel?.kind === 'delete' && (
        <Confirm title={t(`“${spec.title}” silinsin mi?`, `Delete “${spec.title}”?`)} body={t(`${rows.length} kayıt ve tüm sürümler silinecek. Geri alınamaz.`, `${count(rows.length, '', 'record')} and all versions will be deleted. This cannot be undone.`)} action={t('Aracı ve kayıtları sil', 'Delete tool and records')} onClose={close}
          onConfirm={() => void write(async () => {
            await repo.deleteTool(id)
            go('')
          })} />
      )}
      {panel?.kind === 'reset' && (
        <Confirm title={t(`“${labelOf(panel.actionId)}” uygulansın mı?`, `Apply “${labelOf(panel.actionId)}”?`)} body={t(`${effectOf(panel.actionId).join(', ')}. Geri alınamaz.`, `${effectOf(panel.actionId).join(', ')}. This cannot be undone.`)} action={labelOf(panel.actionId)} onClose={close}
          onConfirm={() => { press(panel.actionId); close() }} />
      )}
    </div>
  )
}
