// The WebView writes localStorage lazily, so a killed app can lose the last change.
// On Android the data goes to SharedPreferences instead and each write is awaited.
import { Capacitor } from '@capacitor/core'
import { Preferences } from '@capacitor/preferences'
import type { KeyValue } from './repo'

const KEY = 'forge.local.v1'
let mirror: string | null = null

export async function loadDeviceStorage(): Promise<void> {
  if (Capacitor.isNativePlatform()) mirror = (await Preferences.get({ key: KEY })).value
}

export function deviceStorage(): KeyValue {
  if (!Capacitor.isNativePlatform()) return localStorage
  return {
    getItem: () => mirror,
    async setItem(key, value) {
      const previous = mirror
      mirror = value
      try {
        await Preferences.set({ key, value })
      } catch (error) {
        mirror = previous
        throw error
      }
    },
  }
}
