import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { dependents, describePart, findPart, listParts, partPrompt, removePart, renamePart, toggleHidden, validateEdit, type Part, type PartInfo, type PartKind } from '../../core/parts'
import type { AppSpec } from '../../core/spec'
import { Icon, Sheet, Waiting, type IconName } from '../../ui/kit'
import { t } from '../../core/i18n'

const LONG_PRESS_MS = 500
const MOVE_TOLERANCE_PX = 10
// A click belongs to the long-press only if it follows the release at once; a later keyboard press must go through.
const CLICK_GRACE_MS = 400
// The part's own description is added in front; together they stay under the 1200 the server accepts.
const MAX_REQUEST = 600

const keyOf = (part: Part) => `${part.kind}:${part.id}`

/** Marks an element as a part of the tool, so holding it opens that part's actions. */
export const partProps = (part: Part, picked: Part | null) => ({
  'data-part': keyOf(part),
  'data-picked': picked && keyOf(picked) === keyOf(part) ? '' : undefined,
})

function partAt(target: EventTarget): Part | null {
  const key = target instanceof Element ? target.closest<HTMLElement>('[data-part]')?.dataset.part : undefined
  if (!key) return null
  const cut = key.indexOf(':')
  return { kind: key.slice(0, cut) as PartKind, id: key.slice(cut + 1) }
}

/** Long-press (or right-click) anywhere inside the element these handlers are spread on. */
export function usePartPress(onPick: (part: Part) => void) {
  const timer = useRef<number | undefined>(undefined)
  const origin = useRef({ x: 0, y: 0 })
  // The release that ends a long-press must not also count as a tap on the row or button under it.
  const swallowClick = useRef(false)
  const stop = () => {
    clearTimeout(timer.current)
    timer.current = undefined
  }
  const release = () => {
    stop()
    if (swallowClick.current) setTimeout(() => { swallowClick.current = false }, CLICK_GRACE_MS)
  }
  useEffect(() => stop, [])

  return {
    onPointerDown: (e: PointerEvent) => {
      swallowClick.current = false
      stop()
      const part = partAt(e.target)
      if (!part || e.button !== 0) return
      origin.current = { x: e.clientX, y: e.clientY }
      timer.current = window.setTimeout(() => {
        swallowClick.current = true
        onPick(part)
      }, LONG_PRESS_MS)
    },
    onPointerMove: (e: PointerEvent) => {
      if (Math.hypot(e.clientX - origin.current.x, e.clientY - origin.current.y) > MOVE_TOLERANCE_PX) stop()
    },
    onPointerUp: release,
    onPointerCancel: release,
    onContextMenu: (e: MouseEvent) => {
      const part = partAt(e.target)
      if (!part) return
      e.preventDefault()
      stop()
      onPick(part)
    },
    onClickCapture: (e: MouseEvent) => {
      if (!swallowClick.current) return
      swallowClick.current = false
      e.preventDefault()
      e.stopPropagation()
    },
  }
}

const KIND_ICON: Record<Exclude<PartKind, 'field'>, IconName> = { computed: 'formula', summary: 'sigma', rule: 'tag', action: 'press' }
const iconOf = (spec: AppSpec, part: PartInfo): IconName =>
  part.kind !== 'field' ? KIND_ICON[part.kind] : spec.fields.find((f) => f.id === part.id)?.type === 'number' ? 'number' : 'text'

interface PartsProps {
  spec: AppSpec
  onPick: (part: Part) => void
  onClose: () => void
}

/** Every part of the tool as a list: the same actions as a long-press, reachable by tap, keyboard and screen reader. */
export function PartsSheet({ spec, onPick, onClose }: PartsProps) {
  return (
    <Sheet title={t('Parçalar', 'Parts')} onClose={onClose}>
      <div className="list">
        {listParts(spec).map((part) => (
          <button key={keyOf(part)} className="row" onClick={() => onPick({ kind: part.kind, id: part.id })}>
            <span className="glyph"><Icon name={iconOf(spec, part)} size={18} /></span>
            <span className="grow">
              <span className="title">{part.label}</span>
              <span className="sub">{part.kindName} · {describePart(spec, part)}</span>
            </span>
            {part.hidden && <span className="tag">{t('gizli', 'hidden')}</span>}
            <Icon name="chevron" size={18} />
          </button>
        ))}
      </div>
      <p className="hint">{t('Araçta bir parçaya basılı tutmak da aynı menüyü açar.', 'Holding a part in the tool opens the same menu.')}</p>
    </Sheet>
  )
}

interface PartProps {
  spec: AppSpec
  part: Part
  busy: string | null
  notice: string | null
  onReview: (next: AppSpec) => void
  onAsk: (prompt: string) => Promise<boolean>
  onCancel: () => void
  onClose: () => void
}

const REMOVABLE: PartKind[] = ['computed', 'summary', 'rule']

/** Magic Touch: actions for one part. Device edits go to the change preview; free text goes to the normal AI edit. */
export function PartSheet({ spec, part, busy, notice, onReview, onAsk, onCancel, onClose }: PartProps) {
  const info = findPart(spec, part)
  const [label, setLabel] = useState(info?.label ?? '')
  const [request, setRequest] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [hasAsked, setHasAsked] = useState(false)
  if (!info) return <Sheet title={t('Parça', 'Part')} onClose={onClose}><p className="muted">{t('Bu parça artık araçta yok.', 'This part is no longer in the tool.')}</p></Sheet>

  const propose = (next: AppSpec) => {
    const checked = validateEdit(spec, next)
    if (checked.ok) onReview(checked.spec)
    else setProblem(checked.errors.join('. '))
  }
  const send = async () => {
    if (!request.trim() || busy) return
    setHasAsked(true)
    if (await onAsk(partPrompt(info, request.trim()))) setRequest('')
  }
  const blockers = dependents(spec, part)

  return (
    <Sheet title={info.label} onClose={onClose}>
      <p className="mono muted">{info.kindName} · {describePart(spec, info)}{info.hidden && ` · ${t('gizli', 'hidden')}`}</p>
      <form className="inline" onSubmit={(e) => { e.preventDefault(); propose(renamePart(spec, part, label.trim())) }}>
        <label className="field grow">{t('Ad', 'Name')}
          <input className="input" maxLength={36} value={label} onChange={(e) => { setLabel(e.target.value); setProblem(null) }} />
        </label>
        <button className="btn" disabled={!label.trim() || label.trim() === info.label}>{t('Adı değiştir', 'Rename')}</button>
      </form>
      {part.kind === 'field' && (
        <button className="btn" onClick={() => propose(toggleHidden(spec, part.id))}>{info.hidden ? t('Alanı göster', 'Show field') : t('Alanı gizle', 'Hide field')}</button>
      )}
      {problem && <p className="error" role="alert">{problem}</p>}

      <form className="stack" onSubmit={(e) => { e.preventDefault(); void send() }}>
        <label className="field">{t('Bu parçada ne değişsin?', 'What should change in this part?')}
          <textarea className="input" rows={2} maxLength={MAX_REQUEST} value={request} readOnly={Boolean(busy)} onChange={(e) => setRequest(e.target.value)} />
        </label>
        {busy && <Waiting text={busy} />}
        {busy
          ? <button key="cancel" type="button" className="btn" onClick={onCancel}>{t('İptal', 'Cancel')}</button>
          : <button key="send" className="btn primary" disabled={!request.trim()}><Icon name="send" size={18} />{t('Yapay zekâya gönder', 'Send to AI')}</button>}
      </form>
      {hasAsked && notice && <p className="card" role="alert">{notice}</p>}

      {REMOVABLE.includes(part.kind) && (blockers.length > 0
        ? <p className="hint">{t(`Kaldırılamaz: ${blockers.join(', ')} buna bağlı.`, `Cannot be removed: ${blockers.join(', ')} ${blockers.length === 1 ? 'depends' : 'depend'} on it.`)}</p>
        : <button className="btn ghost danger" onClick={() => propose(removePart(spec, part))}><Icon name="trash" size={18} />{t('Kaldır', 'Remove')}</button>)}
    </Sheet>
  )
}
