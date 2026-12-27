// Runs a short flow inside the installed app's WebView. Needs a device/emulator with the debug APK.
import assert from 'node:assert/strict'
import { execSync } from 'node:child_process'
import { _android } from 'playwright'

const adb = (cmd) => execSync(`adb ${cmd}`, { encoding: 'utf8' }).trim()
adb('shell am force-stop tr.forge.ai')
adb('shell pm clear tr.forge.ai')
const [device] = await _android.devices()
const launch = async () => {
  await device.shell('am start -n tr.forge.ai/.MainActivity')
  return (await device.webView({ pkg: 'tr.forge.ai' })).page()
}
const page = await launch()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
const button = (name) => page.getByRole('button', { name, exact: true })
const screen = (name) => execSync(`adb exec-out screencap -p > test-results/emu-${name}.png`)
const back = () => adb('shell input keyevent 4')

await button('Elle kur').click()
await page.getByLabel('Aracın adı').fill('Kitaplarım')
await page.getByLabel('1. alanın adı').fill('Kitap')
await button('Taslağı gör').click()
await button('Kaydet ve kullan').click()
await button('Yeni kayıt').click()
await page.getByLabel('Kitap').fill('Tutunamayanlar')
// Hardware back closes the sheet and stays on the tool.
back()
await page.getByRole('dialog').waitFor({ state: 'detached' })
await button('Yeni kayıt').click()
await page.getByLabel('Kitap').fill('Tutunamayanlar')
await button('Kaydet').click()
await page.getByText('Tutunamayanlar').waitFor()
screen('tool')

// Data survives killing the app.
await new Promise((r) => setTimeout(r, Number(process.env.FLUSH_MS ?? 0)))
await device.shell('am force-stop tr.forge.ai')
await new Promise((r) => setTimeout(r, 1500))
const reopened = await launch()
await reopened.getByText('Kitaplarım').first().click()
await reopened.getByText('Tutunamayanlar').waitFor()
assert.deepEqual(errors, [])
console.log('android: ok')
await device.close()
