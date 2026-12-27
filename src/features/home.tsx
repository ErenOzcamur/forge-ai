import { useEffect, useState } from 'react'
import type { Repo, Tool } from '../data/repo'
import { go, Icon, Mark, message } from '../ui/kit'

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
  const records = tools?.reduce((sum, tool) => sum + tool.recordCount, 0) ?? 0

  return (
    <>
      <div className="bench">
        <header className="bar">
          <span className="wordmark grow"><Mark />Forge</span>
          {onSignOut ? <button className="btn quiet" onClick={onSignOut}>Çıkış</button> : <span className="mono muted">bu cihazda</span>}
        </header>
        <h1>Bugün hangi aracı kuralım?</h1>
        {tools === null && !error
          ? <p className="mono muted pulse">araçlar yükleniyor</p>
          : <p className="mono measure"><span>{tools?.length ? `${tools.length} araç` : 'tezgâh boş'}</span>{records > 0 && <span>{records} kayıt</span>}</p>}
        <i className="ruler" aria-hidden="true" />
      </div>
      {error && (
        <div className="card">
          <p className="error" role="alert">{error}</p>
          <button className="btn" onClick={load}>Tekrar dene</button>
        </div>
      )}
      {tools && tools.length > 0 && (
        <section>
          <h2 className="head">Araçların</h2>
          <div className="list">
            {tools.map((tool) => (
              <button key={tool.id} className="row" onClick={() => go(`tool/${tool.id}`)}>
                <span className={`glyph ${tool.spec.theme}`}><Icon name={tool.spec.mode === 'score' ? 'score' : 'rows'} size={18} /></span>
                <span className="grow title">{tool.spec.title}</span>
                <span className="mono muted">{tool.recordCount} kayıt · v{tool.revision}</span>
                <Icon name="chevron" size={16} />
              </button>
            ))}
          </div>
        </section>
      )}
      <section>
        <h2 className="head">Başka yoldan kur</h2>
        <div className="list">
          <button className="row" aria-label="Çizimden kur" onClick={() => go('scan')}>
            <span className="glyph"><Icon name="camera" size={18} /></span>
            <span className="grow"><span className="title">Çizimden kur</span><span className="sub">Kâğıda çizdiğin taslağın fotoğrafından</span></span>
            <Icon name="chevron" size={16} />
          </button>
          <button className="row" aria-label="Elle kur" onClick={() => go('manual')}>
            <span className="glyph"><Icon name="build" size={18} /></span>
            <span className="grow"><span className="title">Elle kur</span><span className="sub">Alanları kendin sırala, yapay zekâsız</span></span>
            <Icon name="chevron" size={16} />
          </button>
        </div>
      </section>
      {tools && tools.length < 3 && (
        <section>
          <h2 className="head">Örnek istekler</h2>
          <div className="list">
            {EXAMPLES.map((example) => (
              <button key={example} className="row example" onClick={() => onExample(example)}>
                <span className="grow">{example}</span>
                <Icon name="insert" size={16} />
              </button>
            ))}
          </div>
          <p className="hint">Dokununca yalnız yazı kutusuna eklenir, gönderilmez.</p>
        </section>
      )}
    </>
  )
}
