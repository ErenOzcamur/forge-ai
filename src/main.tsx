import { createRoot } from 'react-dom/client'
import { App as Native } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource-variable/schibsted-grotesk'
import '@fontsource-variable/martian-mono/standard.css'
import './ui/styles.css'
import { App } from './App'
import { loadDeviceStorage } from './data/device'
import { lang, t } from './core/i18n'

// Android back: close the open sheet first, then go back, and only then leave the app.
if (Capacitor.isNativePlatform()) {
  void Native.addListener('backButton', ({ canGoBack }) => {
    if (document.querySelector('[role="dialog"]')) dispatchEvent(new Event('forge:back'))
    else if (canGoBack && location.hash.length > 2) history.back()
    else void Native.exitApp()
  })
} else if ('serviceWorker' in navigator && import.meta.env.PROD) {
  void navigator.serviceWorker.register('./sw.js')
}

document.documentElement.lang = lang
const root = createRoot(document.getElementById('root')!)
loadDeviceStorage().then(
  () => root.render(<App />),
  () => root.render(<p role="alert">{t('Cihazdaki kayıtlar okunamadı. Uygulamayı kapatıp yeniden aç.', 'The records on this device could not be read. Close the app and open it again.')}</p>),
)
