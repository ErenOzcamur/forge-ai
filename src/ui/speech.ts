// Voice input through Android's own recognizer. The browser build has no button: the keyboard already dictates there.
import { Capacitor } from '@capacitor/core'
import { SpeechRecognition } from '@capacitor-community/speech-recognition'
import { locale, t } from '../core/i18n'

export async function canDictate(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false
  return SpeechRecognition.available().then((r) => r.available, () => false)
}

/** The spoken sentence, or null when the user closed the dialog or said nothing. */
export async function dictate(): Promise<string | null> {
  const permission = await SpeechRecognition.requestPermissions()
  if (permission.speechRecognition !== 'granted') throw new Error(t('Mikrofon izni verilmedi. Telefon ayarlarından Forge için açabilirsin.', 'Microphone access was not allowed. You can turn it on for Forge in the phone settings.'))
  try {
    const { matches } = await SpeechRecognition.start({ language: locale, maxResults: 1, popup: true, prompt: t('Aracını anlat', 'Describe your tool') })
    return matches?.[0]?.trim() || null
  } catch {
    // The dialog rejects on cancel and on "no speech"; it has already told the user.
    return null
  }
}
