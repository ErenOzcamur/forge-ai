import { useEffect, useState, type ReactNode } from 'react'

export const message = (error: unknown): string => (error instanceof Error ? error.message : 'Beklenmeyen bir hata oluştu')

const numbers = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 })
export const show = (value: unknown): string =>
  typeof value === 'number' ? numbers.format(value) : typeof value === 'boolean' ? (value ? 'Evet' : 'Hayır') : typeof value === 'string' ? value : '—'

/** Hash routing, so the Android back button and browser back both work. */
export function useRoute() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const sync = () => setHash(location.hash)
    addEventListener('hashchange', sync)
    return () => removeEventListener('hashchange', sync)
  }, [])
  return hash.replace(/^#\/?/, '').split('/')
}

export const go = (path: string) => {
  location.hash = `/${path}`
}
export const back = () => (history.length > 1 ? history.back() : go(''))

interface SheetProps {
  title: string
  onClose: () => void
  children: ReactNode
}

export function Sheet({ title, onClose, children }: SheetProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', onKey)
    addEventListener('forge:back', onClose)
    return () => {
      removeEventListener('keydown', onKey)
      removeEventListener('forge:back', onClose)
    }
  }, [onClose])
  return (
    <div className="backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="bar">
          <h2 className="grow">{title}</h2>
          <button className="btn ghost icon" onClick={onClose} aria-label="Kapat">✕</button>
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
      <button className="btn" onClick={onClose}>Vazgeç</button>
    </Sheet>
  )
}

interface CommandProps {
  placeholder: string
  busy: string | null
  initial?: string
  onSend: (text: string) => Promise<boolean>
  onCancel: () => void
  onCamera?: () => void
}

/** The one input of the app: type what you want. Text is kept if the request fails. */
export function CommandBar({ placeholder, busy, initial = '', onSend, onCancel, onCamera }: CommandProps) {
  const [text, setText] = useState(initial)
  useEffect(() => setText(initial), [initial])
  const send = async () => {
    if (!text.trim() || busy) return
    if (await onSend(text.trim())) setText('')
  }
  return (
    <div className="command">
      {busy && <p className="status mono pulse" role="status">{busy}</p>}
      <form onSubmit={(e) => { e.preventDefault(); void send() }}>
        {onCamera && (
          <button type="button" className="btn ghost icon" onClick={onCamera} aria-label="Çizimden oluştur">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
          </button>
        )}
        <textarea rows={1} maxLength={1200} value={text} placeholder={placeholder} aria-label={placeholder} onChange={(e) => setText(e.target.value)} />
        {busy
          ? <button type="button" className="btn" onClick={onCancel}>İptal</button>
          : <button className="btn primary icon" disabled={!text.trim()} aria-label="Gönder">↑</button>}
      </form>
    </div>
  )
}
