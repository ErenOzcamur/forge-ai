import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { TEMPLATES } from '../data/templates'
import { LangSwitch, Mark } from '../ui/kit'
import { Capabilities, Ways } from './guide'
import { TemplateCard } from './templates'
import { t } from '../core/i18n'

const ERRORS: Record<string, string> = {
  invalid_credentials: t('E-posta veya parola hatalı.', 'Wrong email or password.'),
  email_not_confirmed: t('E-posta onayı bekleniyor. Gelen kutunu kontrol et.', 'Your email is not confirmed yet. Check your inbox.'),
  user_already_exists: t('Bu e-posta zaten kayıtlı. Giriş yap.', 'This email already has an account. Sign in.'),
  weak_password: t('Parola en az 6 karakter olmalı.', 'The password needs at least 6 characters.'),
  over_email_send_rate_limit: t('Çok fazla e-posta istendi. Biraz sonra dene.', 'Too many emails requested. Try again later.'),
  validation_failed: t('Geçerli bir e-posta ve parola yaz.', 'Enter a valid email and password.'),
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
    if (error) setNotice(ERRORS[error.code ?? ''] ?? (error.status ? error.message : t('Ağ bağlantısı yok. Tekrar dene.', 'No network connection. Try again.')))
    else if (signingUp && !data.session) setNotice(t('Kayıt alındı. E-postandaki bağlantıyla onayla, sonra giriş yap.', 'Account created. Confirm it with the link in your email, then sign in.'))
  }

  return (
    <div className="screen">
      <div className="bench">
        <header className="bar"><span className="wordmark grow"><Mark />Forge</span><LangSwitch /></header>
        <h1>{t('Anlat ya da çiz.', 'Describe it or sketch it.')}<br />{t('Telefonunda çalıştır.', 'Run it on your phone.')}</h1>
        <p className="lede">{t('Forge bir cümleden ya da kâğıttaki çizimden kayıt tutan, hesap yapan küçük araçlar kurar. Araçların hesabında saklanır.', 'Forge turns a sentence or a drawing on paper into a small tool that keeps records and does the maths. Your tools are saved to your account.')}</p>
        <i className="ruler" aria-hidden="true" />
      </div>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <label className="field">{t('E-posta', 'Email')}<input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="field">{t('Parola', 'Password')}<input className="input" type="password" autoComplete={signingUp ? 'new-password' : 'current-password'} minLength={6} required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {notice && <p className="error" role="alert">{notice}</p>}
        <button className="btn primary" disabled={busy}>{busy ? t('Bekle', 'Wait') : signingUp ? t('Kayıt ol', 'Sign up') : t('Giriş yap', 'Sign in')}</button>
      </form>
      <button className="btn ghost" onClick={() => { setSigningUp(!signingUp); setNotice(null) }}>{signingUp ? t('Hesabım var, giriş yap', 'I have an account, sign in') : t('Hesap oluştur', 'Create an account')}</button>
      <section>
        <h2 className="head">{t('Üç yoldan kurulur', 'Three ways to build')}</h2>
        <Ways />
      </section>
      {specimen && (
        <section>
          <h2 className="head">{t('Hazır şablonlar', 'Ready-made templates')}</h2>
          <p className="lede">{t(`${TEMPLATES.length} şablon hazır gelir: ${categories.join(', ')}. Birini seçer, adlarını değiştirir, kaydedersin. Biri şöyle:`, `${TEMPLATES.length} templates are included: ${categories.join(', ')}. Pick one, rename its parts, save it. Here is one:`)}</p>
          <TemplateCard template={specimen} />
        </section>
      )}
      <section>
        <h2 className="head">{t('Kurduktan sonra', 'Once it is built')}</h2>
        <Capabilities />
      </section>
    </div>
  )
}
