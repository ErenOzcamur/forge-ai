// Voice input through Android's own recognizer. The browser build has no button: the keyboard already dictates there.
import { Capacitor } from '@capacitor/core'
import { SpeechRecognition } from '@capacitor-community/speech-recognition'

export async function canDictate(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false
  return SpeechRecognition.available().then((r) => r.available, () => false)
}

/** The spoken sentence, or null when the user closed the dialog or said nothing. */
export async function dictate(): Promise<string | null> {
  const permission = await SpeechRecognition.requestPermissions()
  if (permission.speechRecognition !== 'granted') throw new Error('Mikrofon izni verilmedi. Telefon ayarlarından Forge için açabilirsin.')
  try {
    const { matches } = await SpeechRecognition.start({ language: 'tr-TR', maxResults: 1, popup: true, prompt: 'Aracını anlat' })
    return matches?.[0]?.trim() || null
  } catch {
    // The dialog rejects on cancel and on "no speech"; it has already told the user.
    return null
  }
}
