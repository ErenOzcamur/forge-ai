// Drives the built app in Chrome at phone size. Run: npm run build && node tests/e2e.mjs
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'

const server = await preview({ preview: { port: 4317 } })
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 360, height: 800 }, reducedMotion: 'reduce' })
// The app opens in English; this walk is in Turkish, the English one is at the end.
await page.addInitScript(() => localStorage.setItem('forge.lang', 'tr'))
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
const shot = (name) => page.screenshot({ path: `${process.env.SHOTS ?? 'test-results'}/${name}.png` })
const button = (name) => page.getByRole('button', { name, exact: true })
const url = 'http://localhost:4317/'

const seeded = {
  versions: [{
    revision: 1, source: 'text', createdAt: new Date().toISOString(),
    spec: {
      schemaVersion: 1, title: 'Ders Takibi', mode: 'records', theme: 'paper',
      fields: [
        { id: 'kod', type: 'text', label: 'Öğrenci kodu', required: true, hidden: false },
        { id: 'vize', type: 'number', label: 'Vize', required: true, min: 0, max: 100, hidden: false },
        { id: 'final', type: 'number', label: 'Final', required: true, min: 0, max: 100, hidden: false },
      ],
      params: [{ id: 'esik', label: 'Geçme sınırı', value: 60, min: 0, max: 100 }],
      computed: [{ id: 'notu', label: 'Başarı notu', formula: 'vize*0.4+final*0.6' }],
      rules: [{ when: 'notu < esik', label: 'Kaldı', tone: 'bad' }, { when: 'notu >= esik', label: 'Geçti', tone: 'good' }],
      summaries: [{ id: 'ort', agg: 'avg', of: 'notu', label: 'Sınıf ortalaması' }],
      actions: [],
    },
  }],
  records: {}, updatedAt: new Date().toISOString(),
}

try {
  await page.goto(url)
  // An empty bench gets the full introduction; once a tool exists the heading is short
  await page.getByRole('heading', { name: 'Bugün hangi aracı kuralım?' }).waitFor()
  await shot('01-home-empty')

  // Templates: the gallery filters by category, a pick opens the draft without AI, the saved tool runs, back lands on home
  await page.getByRole('button', { name: /^Tümü: \d+ şablon$/ }).click()
  await shot('11-templates')
  await button('Spor').click()
  assert.equal(await page.getByRole('button', { name: /^Ders notları/ }).count(), 0, 'the filter hides other categories')
  await page.getByRole('button', { name: /^Maç skoru/ }).click()
  await page.getByText('şablon · Spor').waitFor()
  // The draft shows the scoreboard it will become: its counters at their starting value
  assert.deepEqual(await page.locator('.specimen .counter .figure').allTextContents(), ['0', '0'])
  await shot('11b-template-draft')
  await button('Kaydet ve kullan').click()
  await button('Ev sahibi +1').click()
  await page.locator('.counter').first().getByText('1', { exact: true }).waitFor()
  // A button that asks first says what it is and what it will change
  await button('Yeni maç').click()
  await page.getByRole('dialog', { name: '“Yeni maç” uygulansın mı?' }).getByText('Ev sahibi 1 → 0. Geri alınamaz.').waitFor()
  await shot('07b-reset-confirm')
  await button('Vazgeç').click()
  await page.goBack()
  await page.getByRole('heading', { name: 'Ne kuralım?' }).waitFor()
  await page.getByText('2 sayaç · v1').waitFor()
  assert.equal(await page.getByText('Anlat, çiz ya da elle kur').count(), 0, 'no introduction once a tool exists')
  await shot('06b-home-one-tool')
  await button('Şablonlar').click()
  await page.getByRole('heading', { name: 'Şablonlar' }).waitFor()
  await page.goBack()
  await page.getByRole('button', { name: /^Maç skoru Ev sahibi/ }).click()
  await button('Araç menüsü').click()
  await button('Aracı sil').click()
  await button('Aracı ve kayıtları sil').click()
  await button('Ders notları şablonu').click()
  await page.getByText('şablon · Okul').waitFor()
  await button('Vazgeç').click()
  await button('Anlatarak kur').click()
  assert.equal(await page.evaluate(() => document.activeElement?.tagName), 'TEXTAREA', 'the first way leads to the command bar')

  // Manual creation
  await button('Elle kur').click()
  await page.getByLabel('Aracın adı').fill('Kitaplarım')
  await page.getByLabel('1. alanın adı').fill('Kitap')
  await button('Taslağı gör').click()
  await page.getByText('1 parça').waitFor()
  await shot('01b-studio')
  await button('Kaydet ve kullan').click()
  await page.getByRole('heading', { name: 'Kitaplarım' }).waitFor()

  // Seeded grade tracker: add, compute, try a setting, apply, undo
  await page.evaluate((tool) => {
    const db = JSON.parse(localStorage.getItem('forge.local.v1'))
    localStorage.setItem('forge.local.v1', JSON.stringify({ ...db, grades: tool }))
  }, seeded)
  await page.goto(`${url}#/tool/grades`)
  // No records: the summary is a dash, not "0/0", and the list shows the shape of a record
  await page.getByText('Henüz kayıt yok.').waitFor()
  assert.equal(await page.locator('.gauge .figure').textContent(), '—')
  assert.equal(await page.getByText('0/0 kayıt').count(), 0)
  assert.equal(await page.locator('.blank .row').textContent(), 'Öğrenci koduVize —Final —Başarı notu —')
  await shot('02a-grades-empty')
  for (const [kod, vize, final] of [['A01', '60', '60'], ['B02', '80', '70']]) {
    await button('Yeni kayıt').click()
    await page.getByLabel('Öğrenci kodu').fill(kod)
    await page.getByLabel('Vize').fill(vize)
    await page.getByLabel('Final').fill(final)
    await button('Kaydet').click()
    await page.getByRole('dialog').waitFor({ state: 'detached' })
  }
  await page.getByText('67', { exact: true }).waitFor()
  assert.equal(await page.getByText('2/2 kayıt').count(), 0, 'a count is shown only when records are left out')
  assert.equal(await page.locator('.blank').count(), 0)
  await page.reload()
  await page.getByText('67', { exact: true }).waitFor()
  await shot('02-grades')

  await button('Dene').click()
  await page.getByLabel('Geçme sınırı değeri').fill('65')
  await page.getByText('1 sonuç değişiyor').waitFor()
  await shot('03-try')
  await button('Değişikliği incele').click()
  await page.getByText('2 kayıt korunacak · 1 sonuç değişecek').waitFor()
  await shot('04-diff')
  await button('Uygula').click()
  await page.getByText('v2 uygulandı').waitFor()
  assert.equal(await page.locator('.tag.bad').count(), 1)
  await button('Geri al').click()
  await page.getByText('v3', { exact: true }).waitFor()
  assert.equal(await page.locator('.tag.bad').count(), 0)
  assert.equal(await page.locator('.tag.good').count(), 2)

  await button('Hedef bul').first().click()
  await page.getByRole('dialog').getByText('en düşük').waitFor()
  await shot('05-goal')
  await button('Kapat').click()

  // Invalid input is refused
  await button('Yeni kayıt').click()
  await page.getByLabel('Öğrenci kodu').fill('C03')
  await page.getByLabel('Vize').fill('101')
  await page.getByLabel('Final').fill('50')
  await button('Kaydet').click()
  await page.getByText('Vize en fazla 100').waitFor()
  await button('Kapat').click()

  // Without AI configured the command bar says so instead of pretending
  await page.getByLabel('Bu aracı değiştir…').fill('sınırı 70 yap')
  await button('Gönder').click()
  await page.getByText('yapılandırılmamış').waitFor()

  // Magic Touch: hold a summary, rename it through the preview, undo
  const sheet = (name) => page.getByRole('dialog', { name, exact: true })
  const hold = (locator) => locator.click({ delay: 700 })
  await hold(page.getByText('Sınıf ortalaması'))
  await sheet('Sınıf ortalaması').getByLabel('Ad', { exact: true }).fill('Ortalama')
  await shot('08-touch')
  await button('Adı değiştir').click()
  await page.getByText('Özet Sınıf ortalaması → Ortalama').waitFor()
  await button('Uygula').click()
  await page.getByText('v4 uygulandı').waitFor()
  await page.locator('.gauge').getByText('Ortalama', { exact: true }).waitFor()
  await button('Geri al').click()
  await page.getByText('v5', { exact: true }).waitFor()
  await page.locator('.gauge').getByText('Sınıf ortalaması').waitFor()

  // Holding a status inside a row opens the rule, not the record; a plain tap still opens the record
  await hold(page.locator('.tag.good').first())
  await sheet('Geçti').waitFor()
  await button('Kaldır').click()
  await page.getByText('2 kayıt korunacak · 2 sonuç değişecek').waitFor()
  await button('Vazgeç').click()
  assert.equal(await page.getByRole('dialog').count(), 0)
  assert.equal(await page.locator('.tag.good').count(), 2, 'a dropped preview changes nothing')
  await page.locator('button.row').first().click()
  await sheet('Kaydı düzenle').waitFor()
  await button('Kapat').click()

  // The same actions without a long-press: the parts list. What others read cannot be removed; free text needs AI.
  const openPart = async (name) => {
    await button('Araç menüsü').click()
    await button('Parçalar').click()
    await shot('08b-parts')
    await sheet('Parçalar').getByRole('button', { name }).click()
  }
  await openPart(/^Başarı notu/)
  await page.getByText('Kaldırılamaz: Kaldı, Geçti, Sınıf ortalaması buna bağlı.').waitFor()
  assert.equal(await button('Kaldır').count(), 0)
  await sheet('Başarı notu').getByLabel('Bu parçada ne değişsin?').fill('en yakın tam sayıya yuvarla')
  await button('Yapay zekâya gönder').click()
  await sheet('Başarı notu').getByText('yapılandırılmamış').waitFor()
  await button('Kapat').click()

  // Hide a field, then bring it back from the list (the only place a hidden field can be reached)
  const finalColumn = page.locator('.pairs').first().locator('span', { hasText: 'Final' })
  await openPart(/^Final/)
  await button('Alanı gizle').click()
  await page.getByText('Alan Final', { exact: true }).waitFor()
  await button('Uygula').click()
  await page.getByText('v6 uygulandı').waitFor()
  assert.equal(await finalColumn.count(), 0)
  await page.locator('.pairs').getByText('74', { exact: true }).waitFor()
  await openPart(/^Final.*gizli/)
  await button('Alanı göster').click()
  await button('Uygula').click()
  await page.getByText('v7 uygulandı').waitFor()
  await finalColumn.waitFor()

  // Teach by Example: one example fits every weight, the question asked settles it, a contradiction is shown
  await button('Araç menüsü').click()
  await button('Örnekle öğret').click()
  const teach = sheet('Örnekle öğret')
  const fillExample = async (row, values) => {
    for (const [name, value] of Object.entries(values)) await teach.getByLabel(`${row}. örnek ${name}`).fill(value)
  }
  await fillExample(1, { Vize: '80', Final: '80' })
  await teach.getByText('1. örnek eksik').waitFor()
  await fillExample(1, { 'Beklenen sonuç': '80' })
  await teach.getByText('101 farklı ağırlık uyuyor').waitFor()
  await teach.getByText('Vize 100, Final 0 olursa sonuç ne olmalı?').waitFor()
  assert.equal(await button('Değişikliği incele').isDisabled(), true, 'an ambiguous rule cannot be added')
  await shot('09-teach-question')
  await button('Bu soruyu örnek olarak ekle').click()
  assert.equal(await teach.getByLabel('2. örnek Vize').inputValue(), '100')
  await fillExample(2, { 'Beklenen sonuç': '30' })
  await teach.getByText('%30 · %70').waitFor()
  await button('Örnek ekle').click()
  await fillExample(3, { Vize: '0', Final: '100', 'Beklenen sonuç': '50' })
  await teach.getByText('Çelişen örnekler: 2, 3.').waitFor()
  await shot('09b-teach-conflict')
  assert.equal(await teach.getByLabel('3. örnek Final').inputValue(), '100', 'contradicting values are left as typed')
  await button('3. örneği sil').click()
  await teach.getByText('%30 · %70').waitFor()
  await teach.getByLabel('Nereye yazılsın?').selectOption({ label: 'Yeni hesap olarak ekle' })
  await teach.getByLabel('Yeni hesabın adı').fill('Yeni not')
  await shot('10-teach')
  await button('Değişikliği incele').click()
  await page.getByText('Hesap eklendi').waitFor()
  await button('Uygula').click()
  await page.getByText('v8 uygulandı').waitFor()
  await page.getByText('Yeni not 73').waitFor()
  await page.getByText('3 alan · 2 kayıt').waitFor()
  assert.equal(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('forge.local.v1')).grades.records).length), 2, 'examples are never saved as records')
  await button('Geri al').click()
  await page.getByText('v9', { exact: true }).waitFor()
  assert.equal(await page.getByText('Yeni not').count(), 0)

  // Delete asks first
  await button('Araç menüsü').click()
  await button('Aracı sil').click()
  await button('Vazgeç').click()
  await page.getByRole('heading', { name: 'Ders Takibi' }).waitFor()
  await button("Forge'a dön").click()
  await page.getByText('2 kayıt · v9').waitFor()
  await shot('06-home')

  // Score tool: counters get their own +1 / −1 keys and keep the value
  await page.evaluate((createdAt) => {
    const db = JSON.parse(localStorage.getItem('forge.local.v1'))
    const counter = (id, label) => ({ id, type: 'number', label, required: false, min: 0, hidden: false })
    const spec = { schemaVersion: 1, title: 'Maç Skoru', mode: 'score', theme: 'midnight', fields: [counter('ev', 'Ev sahibi'), counter('konuk', 'Konuk')], params: [], computed: [], rules: [], summaries: [], actions: [] }
    localStorage.setItem('forge.local.v1', JSON.stringify({ ...db, score: { versions: [{ revision: 1, source: 'text', createdAt, spec }], records: {}, updatedAt: createdAt } }))
  }, new Date().toISOString())
  await page.goto(`${url}#/tool/score`)
  assert.equal(await button('Konuk −1').isDisabled(), true, 'cannot go below the minimum')
  await button('Ev sahibi +1').click()
  await button('Ev sahibi +1').click()
  await page.reload()
  await page.locator('.counter').first().getByText('2', { exact: true }).waitFor()
  await shot('07-score')

  // Back after saving a hand-built tool goes home, not to the empty form
  await page.goto(url)
  await page.getByRole('button', { name: 'Elle kur' }).click()
  await page.getByLabel('Aracın adı').fill('Geri denemesi')
  await page.getByLabel('1. alanın adı').fill('Not')
  await button('Taslağı gör').click()
  await button('Kaydet ve kullan').click()
  await button('Yeni kayıt').waitFor()
  await page.goBack()
  await page.getByRole('heading', { name: 'Ne kuralım?' }).waitFor()

  // Edit and delete a record, rename and delete a tool
  await page.goto(url)
  await page.getByRole('button', { name: /Kitaplarım/ }).click()
  await button('Yeni kayıt').click()
  await page.getByLabel('Kitap').fill('İlk ad')
  await button('Kaydet').click()
  await page.getByRole('button', { name: /İlk ad/ }).click()
  await page.getByLabel('Kitap').fill('Yeni ad')
  await button('Kaydet').click()
  await page.getByText('Yeni ad').waitFor()
  await page.reload()
  await page.getByRole('button', { name: /Yeni ad/ }).click()
  await button('Kaydı sil').click()
  await button('Evet, bu kaydı sil').click()
  await page.getByRole('dialog').waitFor({ state: 'detached' })
  assert.equal(await page.getByText('Yeni ad').count(), 0)
  await button('Araç menüsü').click()
  await page.getByLabel('Ad', { exact: true }).fill('Okuduklarım')
  await button('Adı kaydet').click()
  await page.getByRole('heading', { name: 'Okuduklarım' }).waitFor()
  await button('Araç menüsü').click()
  await button('Aracı sil').click()
  await button('Aracı ve kayıtları sil').click()
  await page.getByRole('button', { name: /Ders Takibi/ }).waitFor()
  assert.equal(await page.getByText('Okuduklarım').count(), 0)

  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= 360), true, 'no sideways scroll at 360px')

  // English is the default. Every screen is walked, and no Turkish letter may be left on it.
  const english = await browser.newPage({ viewport: { width: 360, height: 800 }, reducedMotion: 'reduce', locale: 'tr-TR' })
  english.setDefaultTimeout(8000)
  english.on('pageerror', (e) => errors.push(e.message))
  const press = (name) => english.getByRole('button', { name, exact: true }).click()
  const allEnglish = async (where) => {
    const text = await english.evaluate(() => [document.body.innerText, ...[...document.querySelectorAll('[aria-label]:not([lang]),[placeholder]')].flatMap((e) => [e.getAttribute('aria-label'), e.getAttribute('placeholder')])].join('\n'))
    assert.deepEqual(text.match(/.*[çğıöşüÇĞİÖŞÜ].*/g), null, `Turkish left on ${where}`)
    assert.equal(await english.evaluate(() => document.documentElement.scrollWidth <= 360), true, `sideways scroll on ${where}`)
    await english.screenshot({ path: `${process.env.SHOTS ?? 'test-results'}/en-${where}.png` })
  }
  await english.goto(url)
  await english.getByRole('heading', { name: 'What shall we build today?' }).waitFor()
  assert.equal(await english.evaluate(() => document.documentElement.lang), 'en')
  await allEnglish('home')
  await press('Build from a sketch')
  await allEnglish('scan')
  await english.goto(`${url}#/manual`)
  await english.getByLabel('Tool name').waitFor()
  await allEnglish('manual')
  await english.goto(`${url}#/templates`)
  await allEnglish('templates')
  await english.getByRole('button', { name: /^Monthly budget/ }).click()
  await english.getByText('Income - Spending', { exact: true }).waitFor()
  await allEnglish('draft')
  await press('Save and use')
  await allEnglish('empty-tool')
  // 1,500 is fifteen hundred here, and stays so when the record is opened again
  for (const [month, spent, earned] of [['May', '1,500', '2,750.5'], ['June', '900', '950']]) {
    await press('New record')
    await english.getByLabel('Month').fill(month)
    await english.getByLabel('Spending').fill(spent)
    await english.getByLabel('Income').fill(earned)
    await allEnglish('record')
    await press('Save')
    await english.getByRole('dialog').waitFor({ state: 'detached' })
  }
  await english.locator('button.row', { hasText: 'May' }).getByText('1,250.5', { exact: true }).waitFor()
  await allEnglish('tool')
  await english.locator('button.row').first().click()
  assert.equal(await english.getByLabel('Income').inputValue(), '2750.5')
  await press('Close')
  await press('Try')
  await english.getByLabel('Monthly savings goal value').fill('2000')
  await allEnglish('try')
  await press('Review the change')
  await english.getByText('Setting Monthly savings goal').waitFor()
  await allEnglish('preview')
  await press('Apply')
  await english.getByText('v2 applied').waitFor()
  await english.getByRole('button', { name: 'Goal seek' }).first().click()
  await allEnglish('goal')
  await press('Close')
  await english.getByRole('button', { name: /^Versions/ }).click()
  await english.getByText('active').waitFor()
  await allEnglish('versions')
  await press('Close')
  await press('Tool menu')
  await allEnglish('menu')
  await press('Teach by example')
  for (const name of ['Spending', 'Income', 'Expected result']) await english.getByLabel(`Example 1 ${name}`).fill('80')
  await english.getByText('different weightings fit').waitFor()
  await allEnglish('teach')
  await press('Close')
  await press('Tool menu')
  await press('Parts')
  await allEnglish('parts')
  await english.getByRole('dialog').getByRole('button', { name: /^Left over/ }).click()
  await english.getByText('Cannot be removed').waitFor()
  await allEnglish('part')
  await press('Close')
  await press('Back to Forge')
  await english.getByRole('heading', { name: 'What shall we build?' }).waitFor()
  await allEnglish('home-with-tool')
  // The choice is the user's, survives a reload, and leaves saved tools as they were written
  await english.getByLabel('Describe your tool…').fill('a half-written request')
  await press('Türkçeye geç')
  await english.getByRole('heading', { name: 'Ne kuralım?' }).waitFor()
  assert.equal(await english.getByLabel('Aracını anlat…').inputValue(), 'a half-written request')
  await english.reload()
  await english.getByRole('heading', { name: 'Ne kuralım?' }).waitFor()
  await english.getByRole('button', { name: /^Monthly budget Month/ }).waitFor()
  await press('Switch to English')
  await english.getByRole('heading', { name: 'What shall we build?' }).waitFor()

  assert.deepEqual(errors, [])
  console.log('e2e: ok')
} finally {
  await browser.close()
  await server.close()
}
