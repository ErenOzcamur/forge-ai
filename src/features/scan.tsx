import { useState, type ChangeEvent } from 'react'
import { back, Icon, message, Waiting } from '../ui/kit'
import { t } from '../core/i18n'

const MAX_EDGE = 1024
const MAX_BYTES = 1_500_000

/** Re-encodes through a canvas: caps the size and drops EXIF, including location. */
async function toJpeg(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error(t('Bir fotoğraf seç', 'Choose a photo'))
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => {
    throw new Error(t('Bu görsel açılamadı. JPEG veya PNG dene.', 'This image could not be opened. Try a JPEG or PNG.'))
  })
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const url = canvas.toDataURL('image/jpeg', 0.82)
  if (url.length * 0.75 > MAX_BYTES) throw new Error(t('Görsel çok büyük', 'The image is too large'))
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
        <button className="btn ghost icon" onClick={() => { onCancel(); back() }} aria-label={t('Geri', 'Back')}><Icon name="back" /></button>
        <h2 className="grow">{t('Çizimden kur', 'Build from a sketch')}</h2>
      </header>
      <div className={`frame ${busy ? 'scanning' : ''}`}>
        {image
          ? <img src={image} alt={t('Seçilen çizim', 'Selected sketch')} />
          : <><Icon name="image" size={28} /><p>{t('Kâğıda alanları, kutuları ve düğmeleri çiz, sonra fotoğrafını ekle.', 'Draw the fields, boxes and buttons on paper, then add a photo of it.')}</p></>}
      </div>
      <div className="grid">
        <label className="btn"><Icon name="camera" size={18} />{t('Fotoğraf çek', 'Take a photo')}<input type="file" accept="image/*" capture="environment" hidden onChange={pick} /></label>
        <label className="btn"><Icon name="image" size={18} />{t('Galeriden seç', 'Choose from gallery')}<input type="file" accept="image/*" hidden onChange={pick} /></label>
      </div>
      <p className="hint">{t('Fotoğraf yapay zekâ sağlayıcısına (Google Gemini) gönderilir; kişisel bilgi yazma.', 'The photo is sent to the AI provider (Google Gemini). Leave out personal information.')}</p>
      <label className="field">{t('Not (isteğe bağlı)', 'Note (optional)')}
        <input className="input" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      {(problem ?? error) && <p className="error" role="alert">{problem ?? error}</p>}
      <div className="dock">
        {busy && <Waiting text={busy} />}
        <div>
          {busy
            ? <button key="cancel" type="button" className="btn" onClick={onCancel}>{t('İptal', 'Cancel')}</button>
            : <button key="send" className="btn primary" disabled={!image} onClick={() => onSend(image!.split(',')[1]!, note.trim())}>{t('Çizimi yorumla', 'Read the sketch')}</button>}
        </div>
      </div>
    </>
  )
}
