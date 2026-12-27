import { useState, type ChangeEvent } from 'react'
import { back, Icon, message, Waiting } from '../ui/kit'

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
        <button className="btn ghost icon" onClick={() => { onCancel(); back() }} aria-label="Geri"><Icon name="back" /></button>
        <h2 className="grow">Çizimden kur</h2>
      </header>
      <div className={`frame ${busy ? 'scanning' : ''}`}>
        {image
          ? <img src={image} alt="Seçilen çizim" />
          : <><Icon name="image" size={28} /><p>Kâğıda alanları, kutuları ve düğmeleri çiz, sonra fotoğrafını ekle.</p></>}
      </div>
      <div className="grid">
        <label className="btn"><Icon name="camera" size={18} />Fotoğraf çek<input type="file" accept="image/*" capture="environment" hidden onChange={pick} /></label>
        <label className="btn"><Icon name="image" size={18} />Galeriden seç<input type="file" accept="image/*" hidden onChange={pick} /></label>
      </div>
      <p className="hint">Fotoğraf yapay zekâ sağlayıcısına (Google Gemini) gönderilir; kişisel bilgi yazma.</p>
      <label className="field">Not (isteğe bağlı)
        <input className="input" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      {(problem ?? error) && <p className="error" role="alert">{problem ?? error}</p>}
      <div className="dock">
        {busy && <Waiting text={busy} />}
        <div>
          {busy
            ? <button key="cancel" type="button" className="btn" onClick={onCancel}>İptal</button>
            : <button key="send" className="btn primary" disabled={!image} onClick={() => onSend(image!.split(',')[1]!, note.trim())}>Çizimi yorumla</button>}
        </div>
      </div>
    </>
  )
}
