import { useEffect, useLayoutEffect, useRef, useState, type HTMLAttributes, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { canDictate, dictate } from './speech'
import { lang, locale, t } from '../core/i18n'
import { switchLang } from './lang'

export const message = (error: unknown): string => (error instanceof Error ? error.message : t('Beklenmeyen bir hata oluştu', 'Something unexpected went wrong'))

const numbers = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
export const scrollBehavior = (): ScrollBehavior => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth')

export const show = (value: unknown): string =>
  typeof value === 'number' ? numbers.format(value) : typeof value === 'boolean' ? (value ? t('Evet', 'Yes') : t('Hayır', 'No')) : typeof value === 'string' ? value : '—'

// True while a screen the app itself opened is on its way. Going back leaves it alone, so back keeps the place.
let isArriving = false

/** Hash routing, so the Android back button and browser back both work. */
export function useRoute() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const sync = () => setHash(location.hash)
    addEventListener('hashchange', sync)
    return () => removeEventListener('hashchange', sync)
  }, [])
  // A screen the app opens starts at its top. Before paint, so it is never seen at the last screen's scroll position.
  useLayoutEffect(() => {
    if (!isArriving) return
    isArriving = false
    scrollTo(0, 0)
  }, [hash])
  return hash.replace(/^#\/?/, '').split('/')
}

const arrive = (navigate: () => void) => {
  const from = location.hash
  navigate()
  isArriving = location.hash !== from
  // The browser reports the change a task later. Told now, the route and the state set beside it change in one render,
  // and no screen in between is drawn.
  dispatchEvent(new Event('hashchange'))
}
export const go = (path: string) => arrive(() => {
  location.hash = `/${path}`
})
/** Like go, but the screen being left is dropped from history, so back skips it. */
export const swap = (path: string) => arrive(() => location.replace(`#/${path}`))
export const back = () => (history.length > 1 ? history.back() : go(''))

// One authored icon set: 24px grid, 1.7 stroke, round joins.
const ICONS = {
  back: 'M19 12H5M11 6l-6 6 6 6',
  close: 'M6 6l12 12M18 6L6 18',
  more: 'M12 5.5v.01M12 12v.01M12 18.5v.01',
  send: 'M12 19V5M6 11l6-6 6 6',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  image: 'M4 5h16v14H4zM4 15.5l4.5-4.5 4 4 2.5-2.5 5 5M15.5 9v.01',
  build: 'M4 7h10M4 12h10M4 17h6M17 14v6M14 17h6',
  chevron: 'M9 6l6 6-6 6',
  sliders: 'M4 8h9M17 8h3M4 16h3M11 16h9M15 5.5v5M9 13.5v5',
  history: 'M4 12a8 8 0 1 0 2.6-5.9M4 4.5V8h3.5M12 8v4.5l3 1.8',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12v.01',
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  insert: 'M17 7L7 17M7 9v8h8',
  undo: 'M9 7l-4.5 4.5L9 16M5 11.5h9a4.5 4.5 0 0 1 0 9h-2',
  swap: 'M4 8h13M13 4l4 4-4 4M20 16H7M11 12l-4 4 4 4',
  trash: 'M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7M10.5 11v5M13.5 11v5',
  text: 'M6 6h12M12 6v12M9.5 18h5',
  number: 'M9 4L7 20M17 4l-2 16M4.5 9h16M3.5 15h16',
  formula: 'M14 5h-1.5A2.5 2.5 0 0 0 10 7.5V17a2.5 2.5 0 0 1-2.5 2.5H6M6.5 11h7M15 13.5l4.5 5.5M19.5 13.5L15 19',
  tag: 'M4 4h7.5l8.5 8.5-7.5 7.5L4 11.5zM8.5 8.5v.01',
  sigma: 'M17 6.5V5H7l6 7-6 7h10v-1.5',
  press: 'M4 9h16v6H4zM9 12h6',
  mic: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
  rows: 'M4 7h16M4 12h16M4 17h10',
  score: 'M12 4v8M8 8h8M8 18h8',
  shapes: 'M4 5h16v5H4zM4 14h7v5H4zM15 14h5v5h-5z',
}
export type IconName = keyof typeof ICONS

export const Icon = ({ name, size = 20 }: { name: IconName; size?: number }) => (
  <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={name === 'more' ? 2.6 : 1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={ICONS[name]} />
  </svg>
)

/** The Forge mark: an F and the ember block it just made. Same geometry as the app icon. */
export const Mark = ({ size = 20 }: { size?: number }) => (
  <svg width={size * 0.72} height={size} viewBox="164 128 184 256" aria-hidden="true">
    <path d="M164 128h184v64H228v32h88v64h-88v96h-64z" fill="currentColor" />
    <rect x="284" y="320" width="64" height="64" fill="var(--ember)" />
  </svg>
)

/** Named in the language it leads to, for whoever cannot read the current one. The page reloads. */
export const LangSwitch = () => (
  <button className="btn quiet" lang={lang === 'tr' ? 'en' : 'tr'} aria-label={lang === 'tr' ? 'Switch to English' : 'Türkçeye geç'} onClick={switchLang}>{lang === 'tr' ? 'EN' : 'TR'}</button>
)

const TICK_MS = 100
const seconds = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/** Seconds really waited since the caller appeared, e.g. "3,4". */
export function useElapsed(): string {
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    const start = performance.now()
    const timer = setInterval(() => setElapsed(performance.now() - start), TICK_MS)
    return () => clearInterval(timer)
  }, [])
  return seconds.format(elapsed / 1000)
}

/** A request is out and nothing is known about its progress: say so, and show the real time waited. */
export function Waiting({ text }: { text: string }) {
  const elapsed = useElapsed()
  return (
    <div className="waiting">
      <p role="status">{text}</p>
      <span className="mono" aria-hidden="true">{elapsed} {t('sn', 's')}</span>
      <i className="ruler heat" aria-hidden="true" />
    </div>
  )
}

interface FreshProps extends HTMLAttributes<HTMLSpanElement> {
  /** What is watched. */
  value: unknown
  /** The animation class the content wears once the value has changed. */
  effect: 'tick' | 'stamp'
}

/** Content that reacts when its value changes, and stays still when it first appears. */
export function Fresh({ value, effect, className = '', ...rest }: FreshProps) {
  const seen = useRef({ value, turn: 0 })
  if (seen.current.value !== value) seen.current = { value, turn: seen.current.turn + 1 }
  const { turn } = seen.current
  // A new key remounts the span, which is what replays a CSS animation.
  return <span key={turn} className={turn ? `${className} ${effect}` : className} {...rest} />
}

interface SheetProps {
  title: string
  onClose: () => void
  children: ReactNode
}

export function Sheet({ title, onClose, children }: SheetProps) {
  const sheet = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', onKey)
    addEventListener('forge:back', onClose)
    return () => {
      removeEventListener('keydown', onKey)
      removeEventListener('forge:back', onClose)
    }
  }, [onClose])
  useEffect(() => sheet.current?.focus(), [])
  return (
    <div className="backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={sheet} className="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <div className="bar">
          <h2 className="grow">{title}</h2>
          <button className="btn ghost icon" onClick={onClose} aria-label={t('Kapat', 'Close')}><Icon name="close" /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

interface ConfirmProps {
  title: string
  body: string
  action: string
  onConfirm: () => void
  onClose: () => void
}

export function Confirm({ title, body, action, onConfirm, onClose }: ConfirmProps) {
  return (
    <Sheet title={title} onClose={onClose}>
      <p className="muted">{body}</p>
      <button className="btn danger" onClick={onConfirm}>{action}</button>
      <button className="btn" onClick={onClose}>{t('Vazgeç', 'Cancel')}</button>
    </Sheet>
  )
}

interface CommandProps {
  placeholder: string
  busy: string | null
  /** Text put into the box from outside. A new nonce inserts it again, even when the text is the same. */
  insert?: { text: string; nonce: number }
  /** False when the screen itself shows the wait; the bar then only keeps its cancel key. */
  showsWait?: boolean
  /** A problem with the last request. Shown above the input, where the request was made. */
  notice?: string | null
  onSend: (text: string) => Promise<boolean>
  onCancel: () => void
  onCamera?: () => void
}

/** The one input of the app: type what you want. Text is kept if the request fails. */
export function CommandBar({ placeholder, busy, insert, showsWait = true, notice, onSend, onCancel, onCamera }: CommandProps) {
  const [text, setText] = useState(insert?.text ?? '')
  useEffect(() => setText(insert?.text ?? ''), [insert?.nonce])
  const [hasMic, setHasMic] = useState(false)
  const [micError, setMicError] = useState<string | null>(null)
  useEffect(() => void canDictate().then(setHasMic), [])
  // The sentence lands in the box for the user to check; nothing is sent by voice alone.
  const listen = async () => {
    setMicError(null)
    try {
      const said = await dictate()
      if (said) setText((current) => `${current} ${said}`.trim().slice(0, 1200))
    } catch (error) {
      setMicError(message(error))
    }
  }
  const problem = micError ?? notice
  // The screen shows what was asked while it waits, so the box rests. The text is kept and comes back if the request fails.
  const isResting = Boolean(busy) && !showsWait
  const send = async () => {
    if (!text.trim() || busy) return
    if (await onSend(text.trim())) setText('')
  }
  // A hardware Enter sends; Shift+Enter and the phone keyboard's return key still break the line.
  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
    e.preventDefault()
    void send()
  }
  return (
    <div className="command">
      {problem && !busy && <p className="card" role="alert">{problem}</p>}
      {busy && showsWait && <Waiting text={busy} />}
      <form className={busy ? 'is-busy' : undefined} onSubmit={(e) => { e.preventDefault(); void send() }}>
        {onCamera && (
          <button type="button" className="btn ghost icon" onClick={onCamera} disabled={Boolean(busy)} aria-label={t('Çizimden oluştur', 'Create from a sketch')}><Icon name="camera" size={22} /></button>
        )}
        <textarea rows={1} maxLength={1200} value={isResting ? '' : text} placeholder={isResting ? t('Yanıt bekleniyor…', 'Waiting for an answer…') : placeholder} aria-label={placeholder} readOnly={Boolean(busy)}
          onChange={(e) => setText(e.target.value)} onKeyDown={onKeyDown} />
        {hasMic && !busy && (
          <button type="button" className="btn ghost icon" onClick={() => void listen()} aria-label={t('Sesle anlat', 'Describe by voice')}><Icon name="mic" size={22} /></button>
        )}
        {busy
          // Keys keep these two separate DOM nodes. Shared, the tap on İptal turned into a submit button
          // before the browser ran its default action, and the cancelled request was sent again.
          ? <button key="cancel" type="button" className="btn" onClick={onCancel}>{t('İptal', 'Cancel')}</button>
          : <button key="send" className="btn primary icon" disabled={!text.trim()} aria-label={t('Gönder', 'Send')}><Icon name="send" /></button>}
      </form>
    </div>
  )
}
