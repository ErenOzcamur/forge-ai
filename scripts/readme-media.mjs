// Captures the README pictures and demo GIF from the real app, on sample data, without AI.
// Run: VITE_SUPABASE_URL= VITE_SUPABASE_PUBLISHABLE_KEY= npm run build && node scripts/readme-media.mjs   (needs Chrome and ffmpeg)
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { preview } from 'vite'

const OUT = 'docs/media'
const URL = 'http://localhost:4318/'
const GRADES = [['Fizik', 55, 68], ['Kimya', 80, 74], ['Tarih', 40, 52], ['Biyoloji', 90, 85]]
const wait = (ms) => new Promise((done) => setTimeout(done, ms))

const FONTS = [['Display', 'bricolage-grotesque', 'latin'], ['Display', 'bricolage-grotesque', 'latin-ext'], ['Body', 'schibsted-grotesk', 'latin'], ['Mono', 'martian-mono', 'latin']]
const css = `
${FONTS.map(([name, font, set]) => `@font-face { font-family: ${name}; font-weight: 100 900; src: url(/repo/node_modules/@fontsource-variable/${font}/files/${font}-${set}-wght-normal.woff2);${set === 'latin-ext' ? ' unicode-range: U+100-24F;' : ''} }`).join('\n')}
* { box-sizing: border-box; margin: 0; }
body { background: #0e0f11 radial-gradient(#30343b 1px, transparent 1.5px) 0 0 / 20px 20px; color: #ecedee; font-family: Body; overflow: hidden; position: relative; }
h1, h2 { font-family: Display; letter-spacing: -.035em; line-height: 1.02; font-weight: 700; }
.mark { display: flex; align-items: center; gap: 14px; font: 700 30px Display; letter-spacing: -.02em; }
.mark img { width: 46px; border-radius: 11px; border: 1px solid #3a3f47; }
.mono { font: 500 14px Mono; color: #9299a2; }
.phone { position: absolute; border: 7px solid #24272c; border-radius: 40px; overflow: hidden; background: #0e0f11; box-shadow: 0 0 0 1px #4a505a, 0 30px 70px #000a; }
.phone > * { display: block; width: 360px; height: 760px; border: 0; }
b { color: #ff5c28; font-weight: inherit; }`

const banner = `<style>${css} body { width: 1280px; height: 640px; }</style>
<div style="position:absolute;left:72px;top:76px;width:560px">
  <div class="mark"><img src="/icon.svg">Forge AI</div>
  <h1 style="font-size:84px;margin:58px 0 28px">Describe it.<br>Sketch it.<br><b>Use it.</b></h1>
  <p style="font-size:23px;line-height:1.45;color:#b4bac2">Small personal tools from one sentence<br>or a drawing. No generated code runs.</p>
  <p class="mono" style="margin-top:40px">React · Capacitor · Supabase · Gemini</p>
</div>
<div class="phone" style="left:892px;top:84px;transform:scale(.86);transform-origin:0 0"><img src="/repo/${OUT}/score.png"></div>
<div class="phone" style="left:590px;top:44px"><img src="/repo/${OUT}/tool.png"></div>`

const stage = `<style>${css} body { width: 1230px; height: 820px; }
#tap { position: fixed; width: 34px; height: 34px; margin: -17px; border-radius: 50%; background: #ff5c2866; border: 2px solid #ff5c28; opacity: 0; transition: opacity .25s; pointer-events: none; }</style>
<div style="position:absolute;left:80px;top:72px;width:590px">
  <div class="mark"><img src="/icon.svg">Forge AI</div>
  <p class="mono" id="step" style="font-size:18px;margin:170px 0 20px;color:#ff5c28"></p>
  <h2 id="title" style="font-size:66px"></h2>
  <p id="text" style="font-size:26px;line-height:1.45;color:#b4bac2;margin-top:26px"></p>
</div>
<div class="phone" style="left:790px;top:23px"><iframe name="app" src="/"></iframe></div><i id="tap"></i>`

const server = await preview({ preview: { port: 4318, strictPort: true } })
const browser = await chromium.launch({ channel: 'chrome' })

async function newPage(width, height, scale) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, serviceWorkers: 'block' })
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  await page.route('**/repo/**', (route) => route.fulfill({ path: decodeURI(new globalThis.URL(route.request().url()).pathname).replace('/repo/', '') }))
  for (const [name, body] of Object.entries({ banner, stage })) {
    await page.route(`${URL}${name}`, (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: `<!doctype html>${body}` }))
  }
  return page
}

/** Adds sample rows to the newest tool, as if they had been typed earlier. */
const seed = (target) => target.evaluate((grades) => {
  const db = JSON.parse(localStorage.getItem('forge.local.v1'))
  const [id, tool] = Object.entries(db).at(-1)
  const records = Object.fromEntries(grades.map(([ders, vize, final], i) => [`s${i}`, { ders, vize, final }]))
  localStorage.setItem('forge.local.v1', JSON.stringify({ ...db, [id]: { ...tool, records: { ...tool.records, ...records } } }))
}, GRADES)

async function stills() {
  const page = await newPage(360, 760, 2)
  const button = (name) => page.getByRole('button', { name, exact: true })
  const shot = async (name) => {
    await wait(500)
    await page.screenshot({ path: `${OUT}/${name}.png` })
  }
  const fromTemplate = async (name) => {
    await page.goto(`${URL}#/templates`)
    await page.getByRole('button', { name }).click()
    await button('Kaydet ve kullan').click()
  }
  await page.goto(URL)
  await page.getByRole('button', { name: /^Tümü/ }).click()
  await shot('templates')

  await fromTemplate(/^Maç skoru/)
  for (const name of ['Ev sahibi +1', 'Ev sahibi +1', 'Ev sahibi +1', 'Konuk +1']) await button(name).click()
  await page.evaluate(() => document.activeElement?.blur())
  await shot('score')

  await fromTemplate(/^Ders notları/)
  await button('Yeni kayıt').waitFor()
  await seed(page)
  await page.reload()
  await page.getByText('Fizik').first().waitFor()
  await shot('tool')

  await button('Dene').click()
  await page.getByLabel('Geçme notu değeri').fill('70')
  await button('Değişikliği incele').click()
  await shot('preview')
  await button('Vazgeç').click()

  await button('Hedef bul').nth(2).click()
  await shot('goal')
  await button('Kapat').click()

  await button('Araç menüsü').click()
  await button('Örnekle öğret').click()
  for (const [name, value] of [['Vize', '80'], ['Final', '80'], ['Beklenen sonuç', '80']]) await page.getByLabel(`1. örnek ${name}`).fill(value)
  await page.evaluate(() => document.activeElement?.blur())
  await shot('teach')
  await page.context().close()
}

async function film() {
  const page = await newPage(1230, 820, 1)
  await page.goto(`${URL}stage`)
  const app = page.frameLocator('iframe')
  const button = (name) => app.getByRole('button', { name })
  await button(/^Tümü/).waitFor()
  await page.evaluate(() => document.fonts.ready)
  await wait(400)

  const say = (step, title, text) => page.evaluate((parts) => {
    for (const [id, value] of Object.entries(parts)) document.getElementById(id).textContent = value
  }, { step, title, text })
  const tap = async (target) => {
    await target.scrollIntoViewIfNeeded()
    const box = await target.boundingBox()
    await page.evaluate(([x, y]) => Object.assign(document.getElementById('tap').style, { left: `${x}px`, top: `${y}px`, opacity: 1 }), [box.x + box.width / 2, box.y + box.height / 2])
    await wait(350)
    await target.click()
    await page.evaluate(() => { document.getElementById('tap').style.opacity = 0 })
    await wait(650)
  }

  await say('1 / 4', 'Start a tool', 'Describe it, photograph a sketch, or pick a template like here.')
  const frames = []
  let rolling = true
  const camera = (async () => {
    while (rolling) {
      const at = Date.now()
      // Chrome sometimes refuses a capture mid-navigation; the previous frame is then held longer.
      const image = await page.screenshot().catch(() => null)
      if (image) frames.push({ at, image })
      await wait(Math.max(0, 100 - (Date.now() - at)))
    }
  })()

  await wait(1300)
  await tap(button(/^Tümü/))
  await tap(button(/^Ders notları/))
  await wait(900)
  await tap(button('Kaydet ve kullan'))

  await say('2 / 4', 'Use it right away', 'It stores records and calculates results on its own.')
  await tap(button('Yeni kayıt'))
  for (const [i, value] of ['Matematik', '72', '81'].entries()) {
    await app.getByRole('dialog').locator('input').nth(i).pressSequentially(value, { delay: 60 })
  }
  await tap(app.getByRole('button', { name: 'Kaydet', exact: true }))
  const frame = page.frame('app')
  await seed(frame)
  await frame.evaluate(() => location.reload())
  await app.getByText('Fizik').first().waitFor()
  await wait(1500)

  await say('3 / 4', 'Ask “what if?”', 'Move the pass mark and watch every result react. Nothing is saved yet.')
  await tap(button('Dene'))
  const slider = app.locator('input[type=range]').last()
  await slider.focus()
  for (let i = 0; i < 14; i++) {
    await slider.press('ArrowRight')
    await wait(90)
  }
  await wait(1200)

  await say('4 / 4', 'See it before it happens', 'Every change shows its effect first, and can be undone.')
  await tap(button('Değişikliği incele'))
  await wait(1900)
  await tap(button('Uygula'))
  await wait(2000)
  rolling = false
  await camera
  await page.context().close()

  const dir = mkdtempSync(join(tmpdir(), 'forge-film-'))
  const list = frames.map(({ at, image }, i) => {
    writeFileSync(join(dir, `${i}.png`), image)
    return `file '${i}.png'\nduration ${((frames[i + 1]?.at ?? at + 100) - at) / 1000}`
  })
  writeFileSync(join(dir, 'list.txt'), list.join('\n'))
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-i', join(dir, 'list.txt'), '-filter_complex',
    'fps=10,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle', `${OUT}/demo.gif`])
}

try {
  await Promise.all([film(), stills().then(async () => {
    const page = await newPage(1280, 640, 1)
    await page.goto(`${URL}banner`, { waitUntil: 'networkidle' })
    await page.screenshot({ path: `${OUT}/banner.png` })
  })])
} finally {
  await browser.close()
  await server.close()
}
