// Two languages, written side by side where they are used. The language is fixed while a page is open; switching reloads it.
export type Lang = 'tr' | 'en'

export const LANG_KEY = 'forge.lang'

function pick(): Lang {
  // No page: unit tests and the edge function, whose messages go to the Turkish system prompt.
  if (!('document' in globalThis)) return 'tr'
  // English until the user picks Turkish.
  return localStorage.getItem(LANG_KEY) === 'tr' ? 'tr' : 'en'
}

export const lang: Lang = pick()
export const locale = lang === 'tr' ? 'tr-TR' : 'en-US'

export const t = (tr: string, en: string): string => (lang === 'tr' ? tr : en)

/** A number with its noun. Turkish has no plural after a number. */
export const count = (n: number, tr: string, en: string, plural = `${en}s`): string => `${n} ${t(tr, n === 1 ? en : plural)}`

/** A number as it is typed into a field. */
export const typed = (n: string | number): string => (lang === 'tr' ? String(n).replace('.', ',') : String(n))
