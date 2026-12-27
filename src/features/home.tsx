import { useEffect, useState } from 'react'
import type { Repo, Tool } from '../data/repo'
import { go, message } from '../ui/kit'

const EXAMPLES = [
  'Öğrenci kodu, vize ve final girebildiğim bir not takipçisi',
  'Harcamalarımı kategoriyle tutup toplamı gösteren bir araç',
  'İki takım için artı eksi düğmeli skor tablosu',
]

interface Props {
  repo: Repo
  onExample: (text: string) => void
  onSignOut: (() => void) | null
}

export function Home({ repo, onExample, onSignOut }: Props) {
  const [tools, setTools] = useState<Tool[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const load = () => {
    setError(null)
    repo.listTools().then(setTools, (e) => setError(message(e)))
  }
  useEffect(load, [repo])

  return (
    <>
      <header className="bar">
        <span className="mono grow">FORGE</span>
        {onSignOut ? <button className="btn ghost" onClick={onSignOut}>Çıkış</button> : <span className="mono muted">bu cihazda</span>}
      </header>
      <h1>Bugün hangi aracı kuralım?</h1>
      <div className="grid">
        <button className="btn" onClick={() => go('scan')}>Çizimden kur</button>
        <button className="btn" onClick={() => go('manual')}>Elle kur</button>
      </div>
      {error && (
        <div className="card">
          <p className="error" role="alert">{error}</p>
          <button className="btn" onClick={load}>Tekrar dene</button>
        </div>
      )}
      {tools === null && !error && <p className="mono muted pulse">araçlar yükleniyor</p>}
      {tools && tools.length > 0 && (
        <section>
          <h2>Araçların</h2>
          <div className="list">
            {tools.map((tool) => (
              <button key={tool.id} className="row" onClick={() => go(`tool/${tool.id}`)}>
                <span className="grow">{tool.spec.title}</span>
                <span className="mono muted">{tool.recordCount} kayıt · v{tool.revision}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      {tools && tools.length < 3 && (
        <section>
          <p className="muted">Örnek istekler (dokununca yalnız yazıya eklenir)</p>
          <div className="list">
            {EXAMPLES.map((example) => (
              <button key={example} className="row muted" onClick={() => onExample(example)}>{example}</button>
            ))}
          </div>
        </section>
      )}
    </>
  )
}
