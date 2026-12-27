# Forge

Türkçe anlatımdan veya el çiziminden çalışan mini araçlar. React + Capacitor (Android) + Supabase + Gemini.

- Bağlantı: `bash scripts/connect.sh` (ayrıntı: `docs/SETUP.md`)
- Test durumu: `docs/TEST-RAPORU.md`
- Anahtar yokken uygulama cihazda çalışır; yapay zekâ kapalıdır ve bunu söyler.

```sh
npm install
npm run dev           # tarayıcıda
npm test              # birim testleri
VITE_SUPABASE_URL= VITE_SUPABASE_PUBLISHABLE_KEY= npm run build && node tests/e2e.mjs   # yerel kip
LIVE=1 npx vitest run tests/live.test.ts                                       # gerçek proje
npm run apk:release   # imzalı APK: android/app/build/outputs/apk/release/
```

APK derlemesi JDK 25 ve `/opt/homebrew/share/android-commandlinetools` SDK yolunu bekler.
İmza anahtarı depo dışındadır: `~/.forge-keys/`. Kaybolursa güncelleme mevcut kurulumun üstüne yüklenemez.

Telefona kurulum: `Forge.apk` dosyasını telefona gönder, aç, "bilinmeyen kaynaklar" iznini ver.
