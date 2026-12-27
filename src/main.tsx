import { createRoot } from 'react-dom/client'
import { App as Native } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource-variable/schibsted-grotesk'
import '@fontsource-variable/martian-mono/standard.css'
import './ui/styles.css'
import { App } from './App'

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

createRoot(document.getElementById('root')!).render(<App />)
