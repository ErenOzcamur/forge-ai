# Forge AI test raporu (28 Aralık 2026)

Ortam: Android emülatörü (API 36, gerçek Supabase projesi ve gerçek Gemini), Chrome (360×800, yerel kip). **Fiziksel telefonda denenmedi.**

Koşulanlar: birim testleri, `tests/e2e.mjs`, `tests/live.test.ts`, `.maestro/` akışları (1–14 ve 0 son turda geçti; sonrasında yalnız şablonlardaki ₺ yerine TL yazıldı ve 0, 5, 7, 9 yeniden geçti). Zorlu akışlar: binlik ayraç ve çift dokunma, iptal, çevrimdışı, hızlı skor, üretim sırasında kapatma ve arka plan, mikrofon reddi, yatay ekran, giriş hataları.

| No | Deneme | Durum | Kanıt veya eksik |
|---|---|---|---|
| T01 | Kayıt, giriş, çıkış | Geçti | Maestro 1 ve 4; e-posta onayı kapalı |
| T02 | B hesabı A'nın verisine erişemez | Geçti | canlı test |
| T03 | Araç oluştur, yeniden aç | Geçti | Maestro 1 |
| T04 | Kayıt ekle, düzenle, sil | Geçti | ekleme Maestro; düzenleme ve silme tarayıcıda |
| T05 | Sınır değerler | Geçti | birim testi |
| T06 | Hesap ve ortalama | Geçti | birim ve tarayıcı testi |
| T07 | Kural değişince veriler aynı | Geçti | canlı test ve Maestro 2 |
| T08 | Önizlemeyi iptal et | Geçti (kod) | ayrı test yok |
| T09 | Eski sürüme dön | Geçti | birim ve tarayıcı testi |
| T10 | Geçersiz tanım reddedilir | Geçti | birim testi |
| T11 | Eski sürümle düzenleme | Geçti | canlı test reddi doğruluyor; iki cihazla denenmedi |
| T12 | Çift dokunma, bağlantı kopması | Geçti (emülatör) | Maestro 7 ve 9 |
| T13 | Kamera, galeri | Geçti (emülatör) | izin reddi denenmedi |
| T14 | Çizimden sayaçlar | Geçti | Maestro 3, gerçek model |
| T15 | Skor kalıcılığı | Geçti | uygulama kapatılıp açıldı; sıfırlama onayı Maestro 10'da vazgeçilerek denendi |
| T16 | Yapay zekâsız kullanım | Geçti | yerel testler, şablonlar |
| T17 | Ağ kesintisinde açılış | Geçti (emülatör) | kayıtlı araçlar listelenir, kayıtlar açılmaz |
| T18 | 429, geçersiz çıktı, takılan istek | Kısmen | birim testi |
| T19 | Araç silme | Geçti | tarayıcı testi |
| T20 | İmzalı APK | Kısmen | emülatörde; telefonda prova yok |
| Ses | Sesle anlatım | Kısmen | Türkçe tanıma penceresi açılıyor; konuşulan metnin kutuya düşmesi denenmedi |

## Bilinen sınırlar

- Maestro, alt pencerelerin (kayıt, önizleme) içini her zaman göremiyor; akışlar oraya konumla dokunuyor. TalkBack denenmedi.
- Maestro 3 akışı galeride `Pictures` klasöründe tek bir çizim görseli bekler ve ona konumla dokunur.
- Hedef bulma en fazla 100.000 adım tarar.
