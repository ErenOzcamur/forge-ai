# Forge AI test raporu (27 Aralık 2026)

Ortam: Chrome (360×800) ve Android emülatörü (API 36). Fiziksel telefon, gerçek Supabase projesi ve gerçek Gemini **denenmedi**.

| No | Deneme | Durum | Kanıt veya eksik |
|---|---|---|---|
| T01 | Kayıt, onay, giriş, çıkış | Denenmedi | Supabase projesi gerekli |
| T02 | B hesabı A'nın verisine erişemez | Kısmen | RLS bellek içi Postgres'te geçti; canlı projede denenmedi |
| T03 | Araç oluştur, adlandır, yeniden aç | Geçti (cihazda) | tarayıcı ve emülatör testi |
| T04 | Kayıt ekle, düzenle, sil | Geçti (cihazda) | tarayıcı testi; Supabase'de denenmedi |
| T05 | 0, 100, boş, −1, 101, 65,5 | Geçti | birim testi |
| T06 | 60 ve 74, ortalama 67 | Geçti | birim ve tarayıcı testi |
| T07 | Eşik 60→65, veriler aynı | Geçti | birim ve tarayıcı testi |
| T08 | Önizlemeyi iptal et | Geçti (kod) | iptal hiçbir yazma yapmaz; ayrı test yok |
| T09 | Eski sürüme dön, yeni satırlar kalır | Geçti | `restoreSpec` birim testi, tarayıcıda geri alma |
| T10 | Geçersiz tanım reddedilir | Geçti | birim testi |
| T11 | Eski sürümle düzenleme | Kısmen | çakışma kontrolü var; iki cihazla denenmedi |
| T12 | Çift dokunma, bağlantı kopması | Denenmedi | |
| T13 | Kamera, galeri | Geçti (emülatör) | çekim ve galeri açılışı; izin reddi denenmedi |
| T14 | Çizimden iki sayaç | Denenmedi | Gemini gerekli |
| T15 | Skor kalıcılığı, sıfırlama onayı | Kısmen | sayaçlar tarayıcıda; kapatıp açma skorla denenmedi |
| T16 | Yapay zekâsız kullanım | Geçti | tüm yerel testler |
| T17 | Ağ kesintisinde açılış | Denenmedi | bulut modu gerekli |
| T18 | Onay bekleme, 429, geçersiz çıktı | Kısmen | hata eşlemeleri birim testinde |
| T19 | Araç silme iptali ve silme | Geçti (cihazda) | tarayıcı testi |
| T20 | İmzalı APK, bilgisayarsız açılış, prova | Kısmen | emülatörde açıldı; telefonda prova yok |

## Model denemesi

Mac mini'deki küçük yerel modelle (yalnız geliştirme denemesi) 6 istekten 3'ü doğrulamadan geçti. Bu, Gemini hakkında bilgi vermez.

## Kapsam dışı

Forge DNA ve Forge Live (dokümanda sunum sonrası). "Örnekle öğret" içindeki eşik oyunu ve ayrı kontrol örneği.
