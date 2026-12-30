// Switching the language reloads the page; what was being typed comes along.
import { lang, LANG_KEY } from '../core/i18n'

const UNSENT = 'forge.unsent'

/** What was in the request box when the language was switched. Read once. */
export function takeUnsent(): string {
  const text = sessionStorage.getItem(UNSENT) ?? ''
  sessionStorage.removeItem(UNSENT)
  return text
}

export function switchLang(): void {
  sessionStorage.setItem(UNSENT, document.querySelector<HTMLTextAreaElement>('.command textarea')?.value ?? '')
  localStorage.setItem(LANG_KEY, lang === 'tr' ? 'en' : 'tr')
  location.reload()
}
