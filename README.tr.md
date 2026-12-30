<div align="center">

<a href="https://erenozcamur.github.io/forge-ai/"><img src="docs/media/banner.png" alt="Forge AI: anlat, çiz, kullan" width="100%"></a>

<h3>Bir cümleyi veya çizimi, telefonunda çalışan küçük bir araca dönüştür.</h3>

<p>
  <a href="https://github.com/ErenOzcamur/forge-ai/actions/workflows/ci.yml"><img src="https://github.com/ErenOzcamur/forge-ai/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB" alt="React 19">
  <img src="https://img.shields.io/badge/Capacitor-Android-119EFF?logo=capacitor&logoColor=white" alt="Capacitor, Android">
  <img src="https://img.shields.io/badge/Supabase-3FCF8E?logo=supabase&logoColor=white" alt="Supabase">
</p>

<p>
  <a href="https://erenozcamur.github.io/forge-ai/"><b>▶ Tarayıcında dene</b></a> ·
  <a href="#nasıl-çalışır">Nasıl çalışır</a> ·
  <a href="#kendin-çalıştır">Kendin çalıştır</a> ·
  <a href="README.md">English</a>
</p>

</div>

Not takibi, skor tablosu, birikim hedefli bütçe: uygulama mağazası için fazla küçük, hesap tablosu için fazla uğraştırıcı.
Forge o aracı sen beklerken kurar. Sen kayıt eklersin, hesabı o yapar; sonra değiştirmek için yazman yeter.

<img src="docs/media/demo.gif" alt="Demo: şablondan not takibi kurulur, kayıt eklenir, geçme notu değiştirilir, değişiklik önizlenip uygulanır" width="100%">

<p align="center"><i>Gerçek uygulamadan, örnek verilerle kaydedildi. Uygulama İngilizce açılır, tek dokunuşla Türkçeye geçer. <a href="https://erenozcamur.github.io/forge-ai/">Tarayıcı demosunda</a> şablonlar ve elle kurma var; yapay zekâ orada kapalı, verilerin tarayıcında kalır.</i></p>

## Çizimden çalışan araca

<table>
  <tr>
    <th width="33%">1. Çizim</th>
    <th width="33%">2. Taslak, 2,8 saniye sonra</th>
    <th width="33%">3. Kullanılan araç</th>
  </tr>
  <tr>
    <td><img src="docs/media/sketch-1.png" alt="İki kutulu çizim: Martılar ve Kartallar, her birinde artı ve eksi"></td>
    <td><img src="docs/media/sketch-2.png" alt="Forge'un çizimden okuduğu taslak: iki sayaç, dört düğme"></td>
    <td><img src="docs/media/sketch-3.png" alt="2-1 gösteren bitmiş skor tablosu"></td>
  </tr>
</table>

Bu, Android emülatöründe yapılmış gerçek bir Gemini denemesi. Forge başlığı, iki takım adını ve dört düğmeyi resimden okudu.

## Farkı ne

<table>
  <tr>
    <td width="50%" align="center"><img src="docs/media/preview.png" width="260" alt="Değişiklik önizlemesi: 4 kayıt korunacak, 1 sonuç değişecek"></td>
    <td width="50%" valign="middle">
      <h3>Değişikliği olmadan önce gör</h3>
      <p>Bir kuralı, ayarı veya alanı kendin ya da yapay zekâyla değiştirdiğinde önce önizleme açılır: kaç kayıt korunuyor, hangi sonuçlar değişiyor, neler denetlendi. Uygula ya da hiçbir şeye dokunmadan vazgeç.</p>
      <p>Uygulanan her değişiklik, geri dönebileceğin bir sürümdür.</p>
    </td>
  </tr>
  <tr>
    <td valign="middle">
      <h3>Ne gerektiğini sor</h3>
      <p><i>“Geçmek için finalden kaç almalıyım?”</i> “Hedef bul”, yeterli olan en düşük tam sayıyı hesaplar ve bir altında ne olacağını da gösterir.</p>
    </td>
    <td align="center"><img src="docs/media/goal.png" width="260" alt="Hedef bul: geçmek için gereken en düşük final notu 74"></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/media/teach.png" width="260" alt="Örnekle öğret: 101 ağırlık uyduğu için Forge soru soruyor"></td>
    <td valign="middle">
      <h3>Örnekle öğret</h3>
      <p>İki değerin ağırlığını bilmiyor musun? Beklediğin birkaç sonucu yaz. Forge bunlara uyan tam yüzdelik ağırlıkları arar; birden fazlası uyuyorsa yeni bir örnek ister. Örneklerin çelişiyorsa hangileri olduğunu gösterir.</p>
      <p>Bu özellik cihazda, yapay zekâ olmadan çalışır.</p>
    </td>
  </tr>
  <tr>
    <td valign="middle">
      <h3>Yapay zekâsız başla</h3>
      <p>Okul, para, spor, iş ve günlük yaşam için dokuz şablon ve elle kurma ekranı var. Anahtar tanımlı değilken araçlar cihazında durur ve yukarıdaki özellikler yine çalışır. Yalnız hesap, eşitleme ve yapay zekâ kapalıdır; uygulama bunu açıkça söyler.</p>
    </td>
    <td align="center"><img src="docs/media/templates.png" width="260" alt="Şablon galerisi"></td>
  </tr>
</table>

## Nasıl çalışır

Model hiçbir zaman kod yazmaz. Aracı tarif eden küçük bir JSON olan **AppSpec**'i doldurur; kabul edip etmemeye uygulama karar verir.

```mermaid
flowchart TD
    A["Cümle veya çizim"] --> B["Edge function<br/>giriş, hız sınırı"]
    B --> C["Gemini"]
    C --> D{"AppSpec<br/>geçerli mi?"}
    D -- "hayır: bir düzeltme hakkı" --> C
    D -- evet --> E["Önizleme"]
    E -- "onaylarsan" --> F["Çalışan araç"]
    T["Şablon veya elle kurma"] --> E
```

Eksiksiz bir araç bundan ibaret:

```json
{
  "schemaVersion": 1,
  "title": "Ders notları",
  "mode": "records",
  "theme": "paper",
  "fields": [
    { "id": "course", "type": "text", "label": "Ders" },
    { "id": "midterm", "type": "number", "label": "Vize", "min": 0, "max": 100 },
    { "id": "final", "type": "number", "label": "Final", "min": 0, "max": 100 }
  ],
  "params": [{ "id": "pass", "label": "Geçme notu", "value": 60, "min": 0, "max": 100 }],
  "computed": [{ "id": "grade", "label": "Ders notu", "formula": "midterm * 0.4 + final * 0.6" }],
  "rules": [
    { "when": "grade >= pass", "label": "Geçti", "tone": "good" },
    { "when": "grade < pass", "label": "Kaldı", "tone": "bad" }
  ],
  "summaries": [{ "id": "average", "agg": "avg", "of": "grade", "label": "Ortalama" }]
}
```

- **`eval` yok.** Formülleri sayı, alan adı, karşılaştırma ve altı işlev bilen [küçük bir ayrıştırıcı](src/core/formula.ts) çalıştırır.
- **Kayıtların korunur.** Alan silen veya alanın türünü değiştiren düzenleme, kimden gelirse gelsin [reddedilir](src/core/spec.ts).
- **Anahtar sunucuda kalır.** Gemini anahtarı edge function secret olarak saklanır; satır düzeyinde güvenlik her hesabın araçlarını ayrı tutar.

## Kendin çalıştır

Node.js 24 veya üstü yeterli. Başlamak için hesap veya anahtar gerekmez:

```sh
git clone https://github.com/ErenOzcamur/forge-ai.git
cd forge-ai
npm install
npm run dev
```

Hesap, eşitleme ve yapay zekâ için kendi ücretsiz Supabase projeni ve Gemini anahtarını bağla: **[kurulum rehberi](docs/SETUP.md)** (İngilizce).

<details>
<summary><b>Testler ve Android derlemesi</b></summary>

```sh
npm test                                   # birim testleri

# tarayıcı testi, yerel kipte (Chrome gerekir)
VITE_SUPABASE_URL= VITE_SUPABASE_PUBLISHABLE_KEY= npm run build && node tests/e2e.mjs

LIVE=1 npx vitest run tests/live.test.ts   # kendi Supabase ve Gemini bağlantınla, kayıt açıkken
npm run apk                                # hata ayıklama APK'sı
npm run apk:release                        # imzalı APK, kendi android/keystore.properties dosyan gerekir
```

APK betikleri macOS, JDK 25 ve `/opt/homebrew/share/android-commandlinetools` yolunda Android SDK bekler; başka kurulumda yolları `package.json` içinde değiştir. [Maestro](https://maestro.mobile.dev) Android akışları `.maestro/` klasöründedir; Türkçe arayüzü okurlar; önce dili değiştiren `0-giris.yaml` çalıştırılmalı.

`node scripts/readme-media.mjs` bu sayfadaki demoyu ve ekran görüntülerini yerel kip derlemesinden sonra yeniden çeker; Chrome ve ffmpeg ister (çizim görselleri emülatörden alındı).

</details>

<details>
<summary><b>Proje yapısı</b></summary>

| Yol | İçerik |
|---|---|
| `src/core/` | AppSpec şeması, formül ayrıştırıcı, motor, fark, hedef bul, örnekle öğret |
| `src/data/` | Ortak bir arayüzle cihaz ve Supabase depolaması, yapay zekâ istemcisi, şablonlar |
| `src/features/` | Ekranlar |
| `src/ui/` | Ortak bileşenler ve stiller |
| `src/core/i18n.ts` | İngilizce ve Türkçe: her metin iki dilde yan yana yazılır |
| `supabase/` | Veritabanı şeması ve `forge-generate` edge function |
| `tests/`, `.maestro/` | Birim, tarayıcı, canlı ve Android testleri |

</details>

## Durum

Forge, Aralık 2026'daki canlı demo için geliştirildi. Chrome'da ve Android emülatöründe denendi, **fiziksel telefonda henüz denenmedi**. Geçenler ve açık kalanlar [test raporunda](docs/TEST-REPORT.md) (İngilizce).

Bir araçta en fazla 8 alan olur; alanlar sayı veya metindir. Oyun, mesajlaşma, ödeme, bildirim ve internetten veri çekme kapsam dışıdır; böyle bir istek gelirse Forge bunu söyler.

## Lisans

[MIT](LICENSE)
