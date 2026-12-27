import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { TEMPLATES } from '../data/templates'
import { Mark } from '../ui/kit'
import { Capabilities, Ways } from './guide'
import { TemplateCard } from './templates'

const ERRORS: Record<string, string> = {
  invalid_credentials: 'E-posta veya parola hatalı.',
  email_not_confirmed: 'E-posta onayı bekleniyor. Gelen kutunu kontrol et.',
  user_already_exists: 'Bu e-posta zaten kayıtlı. Giriş yap.',
  weak_password: 'Parola en az 6 karakter olmalı.',
  over_email_send_rate_limit: 'Çok fazla e-posta istendi. Biraz sonra dene.',
  validation_failed: 'Geçerli bir e-posta ve parola yaz.',
}

const [specimen] = TEMPLATES
const categories = [...new Set(TEMPLATES.map((t) => t.category))]

export function Auth({ client }: { client: SupabaseClient }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [signingUp, setSigningUp] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const submit = async () => {
    setBusy(true)
    setNotice(null)
    const credentials = { email: email.trim(), password }
    const { data, error } = signingUp ? await client.auth.signUp(credentials) : await client.auth.signInWithPassword(credentials)
    setBusy(false)
    if (error) setNotice(ERRORS[error.code ?? ''] ?? (error.status ? error.message : 'Ağ bağlantısı yok. Tekrar dene.'))
    else if (signingUp && !data.session) setNotice('Kayıt alındı. E-postandaki bağlantıyla onayla, sonra giriş yap.')
  }

  return (
    <div className="screen">
      <div className="bench">
        <header className="bar"><span className="wordmark"><Mark />Forge</span></header>
        <h1>Anlat ya da çiz.<br />Telefonunda çalıştır.</h1>
        <p className="lede">Forge bir cümleden ya da kâğıttaki çizimden kayıt tutan, hesap yapan küçük araçlar kurar. Araçların hesabında saklanır.</p>
        <i className="ruler" aria-hidden="true" />
      </div>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <label className="field">E-posta<input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="field">Parola<input className="input" type="password" autoComplete={signingUp ? 'new-password' : 'current-password'} minLength={6} required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {notice && <p className="error" role="alert">{notice}</p>}
        <button className="btn primary" disabled={busy}>{busy ? 'Bekle' : signingUp ? 'Kayıt ol' : 'Giriş yap'}</button>
      </form>
      <button className="btn ghost" onClick={() => { setSigningUp(!signingUp); setNotice(null) }}>{signingUp ? 'Hesabım var, giriş yap' : 'Hesap oluştur'}</button>
      <section>
        <h2 className="head">Üç yoldan kurulur</h2>
        <Ways />
      </section>
      {specimen && (
        <section>
          <h2 className="head">Hazır şablonlar</h2>
          <p className="lede">{TEMPLATES.length} şablon hazır gelir: {categories.join(', ')}. Birini seçer, adlarını değiştirir, kaydedersin. Biri şöyle:</p>
          <TemplateCard template={specimen} />
        </section>
      )}
      <section>
        <h2 className="head">Kurduktan sonra</h2>
        <Capabilities />
      </section>
    </div>
  )
}
