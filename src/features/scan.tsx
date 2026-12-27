import { useState, type ChangeEvent } from 'react'
import { back, message } from '../ui/kit'

const MAX_EDGE = 1024
const MAX_BYTES = 1_500_000

/** Re-encodes through a canvas: caps the size and drops EXIF, including location. */
async function toJpeg(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Bir fotoğraf seç')
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => {
    throw new Error('Bu görsel açılamadı. JPEG veya PNG dene.')
  })
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const url = canvas.toDataURL('image/jpeg', 0.82)
  if (url.length * 0.75 > MAX_BYTES) throw new Error('Görsel çok büyük')
  return url
}

interface Props {
  busy: string | null
  error: string | null
  onSend: (imageBase64: string, note: string) => void
  onCancel: () => void
}

export function Scan({ busy, error, onSend, onCancel }: Props) {
  const [image, setImage] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [problem, setProblem] = useState<string | null>(null)

  const pick = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setProblem(null)
    try {
      setImage(await toJpeg(file))
    } catch (failure) {
      setProblem(message(failure))
    }
  }

  return (
    <>
      <header className="bar">
        <button className="btn ghost icon" onClick={() => { onCancel(); back() }} aria-label="Geri">←</button>
        <h2 className="grow">Çizimden kur</h2>
      </header>
      <p className="muted">Kâğıda alanları, kutuları ve düğmeleri çiz. Fotoğraf yapay zekâ sağlayıcısına (Google Gemini) gönderilir; kişisel bilgi yazma.</p>
      {image && <img className="preview" src={image} alt="Seçilen çizim" />}
      <div className="grid">
        <label className="btn">Fotoğraf çek<input type="file" accept="image/*" capture="environment" hidden onChange={pick} /></label>
        <label className="btn">Galeriden seç<input type="file" accept="image/*" hidden onChange={pick} /></label>
      </div>
      <label className="field">Not (isteğe bağlı)
        <input className="input" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      {(problem ?? error) && <p className="error" role="alert">{problem ?? error}</p>}
      {busy && <p className="mono pulse" role="status">{busy}</p>}
      {busy
        ? <button className="btn" onClick={onCancel}>İptal</button>
        : <button className="btn primary" disabled={!image} onClick={() => onSend(image!.split(',')[1]!, note.trim())}>Çizimi yorumla</button>}
    </>
  )
}
