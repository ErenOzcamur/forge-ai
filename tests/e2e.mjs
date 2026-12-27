// Drives the built app in Chrome at phone size. Run: npm run build && node tests/e2e.mjs
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'

const server = await preview({ preview: { port: 4317 } })
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 360, height: 800 }, reducedMotion: 'reduce' })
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
  await shot('01-home-empty')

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
  for (const [kod, vize, final] of [['A01', '60', '60'], ['B02', '80', '70']]) {
    await button('Yeni kayıt').click()
    await page.getByLabel('Öğrenci kodu').fill(kod)
    await page.getByLabel('Vize').fill(vize)
    await page.getByLabel('Final').fill(final)
    await button('Kaydet').click()
    await page.getByRole('dialog').waitFor({ state: 'detached' })
  }
  await page.getByText('67', { exact: true }).waitFor()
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

  // Delete asks first
  await button('Araç menüsü').click()
  await button('Aracı sil').click()
  await button('Vazgeç').click()
  await page.getByRole('heading', { name: 'Ders Takibi' }).waitFor()
  await button("Forge'a dön").click()
  await page.getByText('2 kayıt · v3').waitFor()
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

  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= 360), true, 'no sideways scroll at 360px')
  assert.deepEqual(errors, [])
  console.log('e2e: ok')
} finally {
  await browser.close()
  await server.close()
}
